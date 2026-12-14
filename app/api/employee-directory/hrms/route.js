import { bad, getModuleAdmin, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';
const MAX_IMPORT_ROWS = 500;

export async function GET() {
  const { error } = await getModuleAdmin('employee-directory');
  if (error) return error;

  const employees = await sql`
    SELECT id, name, phone, email, department, staff_type AS "staffType",
      source_report_date::text AS "reportDate"
    FROM employee_directory_hrms_people
    ORDER BY lower(department), lower(name)
  `;
  return Response.json(employees);
}

export async function POST(request) {
  const { admin, error } = await getModuleAdmin('employee-directory');
  if (error) return error;

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return bad('Upload a valid Excel report.');
  }
  const file = formData.get('file');
  if (!file || typeof file === 'string' || !file.name.toLowerCase().endsWith('.xlsx')) {
    return bad('Choose an .xlsx HRMS report.');
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) {
    return bad('The report must be between 1 byte and 10 MB.');
  }

  let workbook;
  try {
    const ExcelJS = (await import('exceljs')).default;
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await file.arrayBuffer()));
  } catch {
    return bad('Could not read the Excel report. Check that it is a valid .xlsx file.');
  }
  if (workbook.worksheets.length > 20) return bad('The report has too many worksheets.');

  const phones = new Set();
  const employees = [];
  for (const sheet of workbook.worksheets) {
    if (sheet.rowCount > 5000) return bad(`The "${sheet.name}" worksheet has too many rows.`);
    const headers = sheet.getRow(4).values.slice(1)
      .map((value) => String(value ?? '').trim().toLowerCase());
    const columns = Object.fromEntries(headers.map((header, index) => [header, index + 1]));
    const requiredColumns = ['staff name', 'staff phone', 'staff email', 'staff type'];
    if (requiredColumns.some((header) => !columns[header])) {
      return bad(`The "${sheet.name}" worksheet is missing required HRMS columns.`);
    }

    for (let rowNumber = 5; rowNumber <= sheet.rowCount; rowNumber++) {
      const row = sheet.getRow(rowNumber);
      const name = row.getCell(columns['staff name']).text.trim();
      if (!name) continue;

      const employee = {
        name,
        phone: row.getCell(columns['staff phone']).text.trim(),
        email: row.getCell(columns['staff email']).text.trim().toLowerCase(),
        department: sheet.name.trim(),
        staff_type: row.getCell(columns['staff type']).text.trim(),
      };
      if (!employee.name || employee.name.length > 200 ||
          !employee.phone || employee.phone.length > 32 || !/^[0-9+().\-\s]+$/.test(employee.phone) ||
          !employee.department || employee.department.length > 100 || employee.staff_type.length > 100 ||
          employee.email.length > 254 || (employee.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(employee.email))) {
        return bad('An employee record has invalid or missing fields.');
      }
      if (phones.has(employee.phone)) return bad('The report contains duplicate phone numbers.');
      phones.add(employee.phone);
      employees.push(employee);
      if (employees.length > MAX_IMPORT_ROWS) {
        return bad(`The report can contain at most ${MAX_IMPORT_ROWS} employees.`);
      }
    }
  }

  if (!employees.length) return bad('No employee records were found in the report.');

  const imported = await sql`
    INSERT INTO employee_directory_hrms_people
      (name, phone, email, department, staff_type, source_report_date)
    SELECT record.name, record.phone, record.email, record.department, record.staff_type, CURRENT_DATE
    FROM jsonb_to_recordset(${JSON.stringify(employees)}::jsonb) AS record(
        name TEXT, phone TEXT, email TEXT, department TEXT, staff_type TEXT
      )
    ON CONFLICT (phone) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      department = EXCLUDED.department,
      staff_type = EXCLUDED.staff_type,
      source_report_date = EXCLUDED.source_report_date,
      imported_at = now()
    RETURNING id
  `;

  await logAdminAction(admin.email, 'employee_directory.hrms_imported', null, { count: imported.length });
  return Response.json({ imported: imported.length });
}
