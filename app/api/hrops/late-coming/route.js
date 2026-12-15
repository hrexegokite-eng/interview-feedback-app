import { bad, getModuleAdmin, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';
import { normalizeLateEmployeeName, parseLateAttendanceDate } from '@/lib/hrops-late-coming';

export const dynamic = 'force-dynamic';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_ROWS = 5000;
const EMAIL_PATTERN = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

function cellValue(cell) {
  const value = cell.value;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if ('result' in value) return value.result;
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text || '').join('');
    if ('text' in value) return value.text;
  }
  return value;
}

function cellText(cell) {
  return String(cell.text || cellValue(cell) || '').trim();
}

export async function GET() {
  const { error } = await getModuleAdmin('hrops');
  if (error) return error;

  const [attendance, summary, sentCount] = await Promise.all([
    sql`
      SELECT a.id, a.attendance_date::text AS date, a.employee_name AS name,
        a.employee_email AS "employeeEmail", a.manager_email AS "managerEmail",
        (SELECT count(*)::int
         FROM hrops_late_attendance earlier
         WHERE earlier.employee_key = a.employee_key
           AND earlier.status = 'late'
           AND earlier.attendance_date <= a.attendance_date) AS occurrence,
        n.status AS "notificationStatus"
      FROM hrops_late_attendance a
      LEFT JOIN hrops_late_notifications n ON n.attendance_id = a.id
      WHERE a.status = 'late'
      ORDER BY a.attendance_date DESC, lower(a.employee_name)
      LIMIT 1000
    `,
    sql`
      SELECT employee_key, max(employee_name) AS name, count(*)::int AS count
      FROM hrops_late_attendance
      WHERE status = 'late'
      GROUP BY employee_key
      ORDER BY count(*) DESC, lower(max(employee_name))
    `,
    sql`
      SELECT count(*)::int AS count
      FROM hrops_late_notifications
      WHERE status = 'sent'
    `,
  ]);
  return Response.json({
    attendance,
    summary,
    sentCount: sentCount[0].count,
    emailConfigured: Boolean(
      process.env.SMTP_HOST?.trim() &&
      [465, 587].includes(Number(process.env.SMTP_PORT?.trim())) &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim() &&
      process.env.EMAIL_FROM?.trim()
    ),
    hrEmailConfigured: Boolean(process.env.LATE_COMING_HR_EMAIL?.trim()),
  });
}

export async function POST(request) {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return bad('Upload a valid Excel workbook.');
  }
  const file = formData.get('file');
  if (!file || typeof file === 'string' || !file.name.toLowerCase().endsWith('.xlsx')) {
    return bad('Choose an .xlsx attendance workbook.');
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return bad('The workbook must be between 1 byte and 10 MB.');
  }

  let workbook;
  try {
    const ExcelJS = (await import('exceljs')).default;
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await file.arrayBuffer()));
  } catch {
    return bad('Could not read the workbook. Check that it is a valid .xlsx file.');
  }
  if (workbook.worksheets.length > 20) return bad('The workbook has too many worksheets.');

  const attendanceSheet = workbook.getWorksheet('Attendance');
  const masterSheet = workbook.getWorksheet('Employee_Master');
  if (!attendanceSheet || !masterSheet) {
    return bad('The workbook must contain sheets named "Attendance" and "Employee_Master".');
  }
  if (attendanceSheet.rowCount > MAX_ROWS + 1 || masterSheet.rowCount > MAX_ROWS + 1) {
    return bad(`Each worksheet can contain at most ${MAX_ROWS} data rows.`);
  }

  const employees = new Map();
  for (let rowNumber = 2; rowNumber <= masterSheet.rowCount; rowNumber++) {
    const row = masterSheet.getRow(rowNumber);
    const name = cellText(row.getCell(1));
    if (!name) continue;
    if (name.length > 200) return bad(`Employee name in Employee_Master row ${rowNumber} is too long.`);

    const employeeEmail = cellText(row.getCell(2)).toLowerCase();
    const managerEmail = cellText(row.getCell(4)).toLowerCase();
    if ((employeeEmail && !EMAIL_PATTERN.test(employeeEmail)) ||
        (managerEmail && !EMAIL_PATTERN.test(managerEmail))) {
      return bad(`Invalid email address in Employee_Master row ${rowNumber}.`);
    }
    const key = normalizeLateEmployeeName(name);
    if (employees.has(key)) return bad(`Employee_Master contains duplicate names for "${name}".`);
    employees.set(key, { employeeEmail, managerEmail });
  }

  const attendanceByKey = new Map();
  const loggedKeys = new Map();
  for (let rowNumber = 2; rowNumber <= attendanceSheet.rowCount; rowNumber++) {
    const row = attendanceSheet.getRow(rowNumber);
    const status = cellText(row.getCell(5)).toLowerCase();
    if (status !== 'late') continue;

    const name = cellText(row.getCell(2));
    const date = parseLateAttendanceDate(cellValue(row.getCell(1)));
    if (!name || name.length > 200 || !date) {
      return bad(`Attendance row ${rowNumber} must have a valid date in column A and employee name in column B.`);
    }
    const employeeKey = normalizeLateEmployeeName(name);
    const details = employees.get(employeeKey) || { employeeEmail: '', managerEmail: '' };
    attendanceByKey.set(`${date}\n${employeeKey}`, {
      attendanceDate: date,
      employeeKey,
      employeeName: name,
      employeeEmail: details.employeeEmail,
      managerEmail: details.managerEmail,
      status,
      importedBy: admin.email,
    });
  }

  const emailLogSheet = workbook.getWorksheet('Email_Log');
  if (emailLogSheet) {
    if (emailLogSheet.rowCount > MAX_ROWS + 1) {
      return bad(`The Email_Log worksheet can contain at most ${MAX_ROWS} data rows.`);
    }
    for (let rowNumber = 2; rowNumber <= emailLogSheet.rowCount; rowNumber++) {
      const row = emailLogSheet.getRow(rowNumber);
      const status = cellText(row.getCell(3)).toLowerCase();
      if (status && status !== 'sent' && status !== 'sent successfully') continue;

      const name = cellText(row.getCell(2));
      const date = parseLateAttendanceDate(cellValue(row.getCell(1)));
      if (!name || name.length > 200 || !date) continue;

      const employeeKey = normalizeLateEmployeeName(name);
      const key = `${date}\n${employeeKey}`;
      const details = employees.get(employeeKey) || { employeeEmail: '', managerEmail: '' };
      if (!attendanceByKey.has(key)) {
        attendanceByKey.set(key, {
          attendanceDate: date,
          employeeKey,
          employeeName: name,
          employeeEmail: details.employeeEmail,
          managerEmail: details.managerEmail,
          status: 'late',
          importedBy: admin.email,
        });
      }
      loggedKeys.set(key, true);
    }
  }

  const rows = [...attendanceByKey.values()];
  if (!rows.length) return bad('No late attendance rows were found in the Attendance sheet.');

  const imported = await sql`
    INSERT INTO hrops_late_attendance
      (attendance_date, employee_key, employee_name, employee_email, manager_email, status, imported_by)
    SELECT record.attendance_date, record.employee_key, record.employee_name,
      record.employee_email, record.manager_email, record.status, record.imported_by
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS record(
      attendance_date DATE, employee_key TEXT, employee_name TEXT,
      employee_email TEXT, manager_email TEXT, status TEXT, imported_by TEXT
    )
    ON CONFLICT (attendance_date, employee_key) DO UPDATE SET
      employee_name = EXCLUDED.employee_name,
      employee_email = EXCLUDED.employee_email,
      manager_email = EXCLUDED.manager_email,
      status = EXCLUDED.status,
      imported_by = EXCLUDED.imported_by,
      imported_at = now()
    RETURNING id, attendance_date::text AS date, employee_key, employee_name, employee_email, manager_email
  `;
  const loggedRows = imported
    .filter((record) => loggedKeys.has(`${record.date}\n${record.employee_key}`))
    .map((record) => ({ id: record.id }));
  if (loggedRows.length) {
    await sql`
      INSERT INTO hrops_late_notifications
        (attendance_id, employee_name, recipient_email, manager_email, occurrence_count, status, created_by, sent_at)
      SELECT a.id, a.employee_name, a.employee_email, a.manager_email,
        (SELECT count(*)::int
         FROM hrops_late_attendance earlier
         WHERE earlier.employee_key = a.employee_key
           AND earlier.status = 'late'
           AND earlier.attendance_date <= a.attendance_date),
        'sent', ${admin.email}, now()
      FROM hrops_late_attendance a
      JOIN jsonb_to_recordset(${JSON.stringify(loggedRows)}::jsonb) AS logged(id UUID)
        ON logged.id = a.id
      ON CONFLICT (attendance_id) DO NOTHING
    `;
  }
  await logAdminAction(admin.email, 'hrops.late_attendance_imported', null, { count: imported.length });
  return Response.json({ imported: imported.length, previousNotifications: loggedRows.length });
}
