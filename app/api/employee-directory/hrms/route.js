import { getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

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
