import { bad, getModuleAdmin, logAdminAction } from '@/lib/auth';
import { isEmailConfigured, sendTransactionalEmail } from '@/lib/email';
import { sql } from '@/lib/db';
import { ordinalOccurrence } from '@/lib/hrops-late-coming';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export async function POST(_request, { params }) {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;
  const { id } = await params;
  if (!UUID.test(id)) return bad('Invalid attendance record.');
  if (!isEmailConfigured()) {
    return bad('Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM before sending notifications.', 503);
  }

  const hrEmail = process.env.LATE_COMING_HR_EMAIL?.trim().toLowerCase() || '';
  if (hrEmail && !EMAIL_PATTERN.test(hrEmail)) return bad('LATE_COMING_HR_EMAIL is not a valid email address.', 503);

  const records = await sql`
    SELECT id, attendance_date::text AS date, employee_key, employee_name,
      employee_email, manager_email
    FROM hrops_late_attendance
    WHERE id = ${id}::uuid AND status = 'late'
  `;
  const attendance = records[0];
  if (!attendance) return bad('Late attendance record not found.', 404);
  if (!attendance.employee_email || !EMAIL_PATTERN.test(attendance.employee_email)) {
    return bad('No valid employee email is available. Re-import the workbook with an Employee_Master email address.');
  }
  const recipients = [attendance.employee_email, attendance.manager_email, hrEmail].filter(Boolean);
  if (new Set(recipients.map((email) => email.toLowerCase())).size !== recipients.length) {
    return bad('Employee, manager, and HR notification addresses must be different.');
  }

  const occurrenceRows = await sql`
    SELECT count(*)::int AS count
    FROM hrops_late_attendance
    WHERE employee_key = ${attendance.employee_key}
      AND status = 'late'
      AND attendance_date <= ${attendance.date}::date
  `;
  const occurrenceCount = occurrenceRows[0].count;
  const inserted = await sql`
    INSERT INTO hrops_late_notifications
      (attendance_id, employee_name, recipient_email, manager_email, occurrence_count, status, created_by)
    VALUES (
      ${attendance.id}::uuid, ${attendance.employee_name}, ${attendance.employee_email},
      ${attendance.manager_email}, ${occurrenceCount}, 'sending', ${admin.email}
    )
    ON CONFLICT (attendance_id) DO NOTHING
    RETURNING id
  `;
  if (!inserted.length) {
    const previousRows = await sql`
      SELECT status FROM hrops_late_notifications WHERE attendance_id = ${attendance.id}::uuid
    `;
    if (previousRows[0]?.status === 'sent') return Response.json({ sent: true, alreadySent: true });
    return bad('A send attempt already exists for this attendance date. Check the sender mailbox before retrying.', 409);
  }

  const occurrence = ordinalOccurrence(occurrenceCount);
  const [year, month, day] = attendance.date.split('-').map(Number);
  const dateLabel = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const subject = `Late Coming Notification — ${attendance.employee_name} | ${dateLabel}`;
  const text = [
    `Dear ${attendance.employee_name},`,
    '',
    'This is a formal notification from the Human Resources Department regarding your attendance record.',
    '',
    `Our attendance records indicate that you reported late to work on ${dateLabel}. This is your ${occurrence} recorded late arrival.`,
    '',
    'Repeated or uninformed late arrivals may be handled in accordance with the company attendance policy. If you have a valid reason, please inform your Reporting Manager and the HR Department.',
    '',
    'Regards,',
    'Human Resources',
  ].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#222"><p>Dear <strong>${escapeHtml(attendance.employee_name)}</strong>,</p><p>This is a formal notification from the Human Resources Department regarding your attendance record.</p><p>Our attendance records indicate that you reported late to work on <strong>${dateLabel}</strong>. This is your <strong>${occurrence}</strong> recorded late arrival.</p><p>Repeated or uninformed late arrivals may be handled in accordance with the company attendance policy. If you have a valid reason, please inform your Reporting Manager and the HR Department.</p><p>Regards,<br>Human Resources</p></div>`;

  let providerMessageId;
  try {
    providerMessageId = await sendTransactionalEmail({
      to: attendance.employee_email,
      cc: attendance.manager_email ? [attendance.manager_email] : [],
      bcc: hrEmail ? [hrEmail] : [],
      subject,
      html,
      text,
    });
  } catch (sendError) {
    const status = Number.isInteger(sendError.status) ? sendError.status : 502;
    await sql`
      UPDATE hrops_late_notifications
      SET status = 'failed', failure_status = ${status}
      WHERE id = ${inserted[0].id}::uuid
    `;
    await logAdminAction(admin.email, 'hrops.late_notification_failed', attendance.id, { status });
    return bad(sendError.message || 'Could not send this late-coming notification.', status);
  }

  await sql`
    UPDATE hrops_late_notifications
    SET status = 'sent', provider_message_id = ${providerMessageId}, sent_at = now()
    WHERE id = ${inserted[0].id}::uuid
  `;
  await logAdminAction(admin.email, 'hrops.late_notification_sent', attendance.id, { occurrence: occurrenceCount });
  return Response.json({ sent: true });
}
