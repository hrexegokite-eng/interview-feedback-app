import { bad, getModuleAdmin, logAdminAction } from '@/lib/auth';
import { isEmailConfigured, sendTransactionalEmail } from '@/lib/email';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUBJECT = 'Salary Revision and Designation Update';

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function parseEmailList(value, label) {
  if (value === undefined || value === null || value === '') return { emails: [], error: null };
  if (typeof value !== 'string') return { emails: [], error: `${label} must be a comma-separated email list.` };

  const emails = value.split(/[;,\s]+/).filter(Boolean);
  const addressPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;
  if (emails.some((email) => email.length > 254 || !addressPattern.test(email))) {
    return { emails: [], error: `Enter valid email addresses for ${label}.` };
  }
  return { emails, error: null };
}

function formatAmount(amount, currency) {
  const locale = currency === 'INR' ? 'en-IN' : 'en-AE';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function formatEffectiveDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function requireSuperAdmin() {
  return getModuleAdmin('hrops').then((result) => {
    if (result.error) return result;
    if (result.admin.role !== 'superadmin') {
      return { admin: null, error: bad('Super admin access is required.', 403) };
    }
    return result;
  });
}

export async function GET() {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const employees = await sql`
    SELECT id, name, email, department
    FROM employee_directory_hrms_people
    WHERE trim(email) <> ''
    ORDER BY lower(name)
  `;
  return Response.json({ employees, emailConfigured: isEmailConfigured() });
}

export async function POST(request) {
  const { admin, error } = await requireSuperAdmin();
  if (error) return error;
  if (!isEmailConfigured()) {
    return bad('Configure RESEND_API_KEY and EMAIL_FROM before sending salary emails.', 503);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('Invalid salary revision email request.');

  const employeeId = typeof body.employeeId === 'string' ? body.employeeId.trim() : '';
  const designation = typeof body.designation === 'string' ? body.designation.trim() : '';
  const salaryText = typeof body.revisedSalary === 'string' ? body.revisedSalary.trim() : '';
  const currency = body.currency;
  const effectiveDate = typeof body.effectiveDate === 'string' ? body.effectiveDate : '';
  const requestKey = typeof body.requestKey === 'string' ? body.requestKey.trim() : '';
  const cc = parseEmailList(body.cc, 'CC');
  const bcc = parseEmailList(body.bcc, 'BCC');
  const customBody = typeof body.customBody === 'string' ? body.customBody.trim() : '';
  if (cc.error) return bad(cc.error);
  if (bcc.error) return bad(bcc.error);
  if (body.customBody !== undefined && typeof body.customBody !== 'string') return bad('Email body must be plain text.');
  if (customBody.length > 10000) return bad('Email body must be 10,000 characters or fewer.');
  if (cc.emails.length + bcc.emails.length > 49) return bad('CC and BCC can include up to 49 additional recipients.');
  if (!UUID.test(employeeId) || !UUID.test(requestKey)) return bad('Invalid employee or request ID.');
  if (!designation || designation.length > 120 || !/^\d{1,10}(?:\.\d{1,2})?$/.test(salaryText)) {
    return bad('Enter a designation and a valid revised salary.');
  }
  const revisedSalary = Number(salaryText);
  if (!Number.isFinite(revisedSalary) || revisedSalary <= 0 || revisedSalary > 9999999999) {
    return bad('Enter a revised salary greater than zero.');
  }
  if (currency !== 'INR' && currency !== 'AED') return bad('Choose INR or AED.');
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(effectiveDate);
  const parsedDate = dateMatch
    ? new Date(Date.UTC(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3])))
    : null;
  if (!parsedDate || parsedDate.toISOString().slice(0, 10) !== effectiveDate) {
    return bad('Choose a valid effective date.');
  }

  const employees = await sql`
    SELECT id, name, email
    FROM employee_directory_hrms_people
    WHERE id = ${employeeId}::uuid AND trim(email) <> ''
  `;
  const employee = employees[0];
  if (!employee) return bad('Employee not found or no HRMS email address is available.', 404);
  const allRecipients = [employee.email, ...cc.emails, ...bcc.emails];
  const uniqueRecipients = new Set(allRecipients.map((email) => email.toLowerCase()));
  if (uniqueRecipients.size !== allRecipients.length) {
    return bad('The same address cannot appear in To, CC, or BCC more than once.');
  }

  const revisions = await sql`
    INSERT INTO hrops_salary_revision_emails (
      request_key, employee_id, employee_name, recipient_email, designation,
      revised_salary, currency, effective_date, cc_emails, bcc_emails, custom_body, status, created_by
    )
    VALUES (
      ${requestKey}::uuid, ${employee.id}::uuid, ${employee.name}, ${employee.email}, ${designation},
      ${salaryText}::numeric, ${currency}, ${effectiveDate}::date,
      ${cc.emails.join(',')}, ${bcc.emails.join(',')}, ${customBody}, 'pending', ${admin.email}
    )
    ON CONFLICT (request_key) DO NOTHING
    RETURNING id
  `;
  let revisionId = revisions[0]?.id;
  if (!revisions.length) {
    const previous = await sql`
      SELECT id, status, employee_id, employee_name, recipient_email, designation,
             revised_salary, currency, effective_date::text, cc_emails, bcc_emails, custom_body
      FROM hrops_salary_revision_emails
      WHERE request_key = ${requestKey}::uuid
    `;
    const prior = previous[0];
    if (!prior
      || prior.employee_id !== employee.id
      || prior.employee_name !== employee.name
      || prior.recipient_email !== employee.email
      || prior.designation !== designation
      || Number(prior.revised_salary) !== revisedSalary
      || prior.currency !== currency
      || prior.effective_date !== effectiveDate
      || prior.cc_emails !== cc.emails.join(',')
      || prior.bcc_emails !== bcc.emails.join(',')
      || prior.custom_body !== customBody) {
      return bad('This send request does not match the original preview. Preview the message again.', 409);
    }
    if (prior.status === 'sent') return Response.json({ sent: true, alreadySent: true });
    revisionId = prior.id;
    await sql`
      UPDATE hrops_salary_revision_emails
      SET status = 'pending', failure_status = NULL
      WHERE id = ${revisionId}::uuid
    `;
  }

  const amount = formatAmount(salaryText, currency);
  const dateLabel = formatEffectiveDate(effectiveDate);
  const defaultText = [
    `Dear ${employee.name},`,
    '',
    `Effective ${dateLabel}, your revised designation will be ${designation} and your revised salary will be ${amount}.`,
    '',
    'Please contact the Human Resources team if you have any questions.',
    '',
    'Regards,',
    'Human Resources',
  ].join('\n');
  const text = customBody || defaultText;
  const html = `<div>${escapeHtml(text).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>')}</div>`;

  let providerMessageId;
  try {
    providerMessageId = await sendTransactionalEmail({
      to: employee.email,
      cc: cc.emails,
      bcc: bcc.emails,
      subject: SUBJECT,
      html,
      text,
      idempotencyKey: requestKey,
    });
  } catch (sendError) {
    const status = Number.isInteger(sendError.status) ? sendError.status : 502;
    await sql`
      UPDATE hrops_salary_revision_emails
      SET status = 'failed', failure_status = ${status}
      WHERE id = ${revisionId}::uuid
    `;
    await logAdminAction(admin.email, 'hrops.salary_revision_email_failed', revisionId, { status });
    return bad(sendError.message || 'Could not send the salary revision email.', status);
  }

  await sql`
    UPDATE hrops_salary_revision_emails
    SET status = 'sent', provider_message_id = ${providerMessageId}, sent_at = now()
    WHERE id = ${revisionId}::uuid
  `;
  await logAdminAction(admin.email, 'hrops.salary_revision_email_sent', revisionId);
  return Response.json({ sent: true });
}
