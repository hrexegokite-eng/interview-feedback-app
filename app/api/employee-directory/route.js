import { getModuleAdmin, bad } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { error } = await getModuleAdmin('employee-directory');
  if (error) return error;

  const employees = await sql`
    SELECT id, name, employee_id,
      profile->>'department' AS department,
      profile->>'designation' AS designation,
      profile->>'dateJoined' AS "dateJoined",
      profile->>'workLocation' AS "workLocation"
    FROM hrops_people
    ORDER BY lower(name), employee_id
  `;
  return Response.json(employees);
}
