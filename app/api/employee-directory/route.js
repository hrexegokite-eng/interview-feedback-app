import { getModuleAdmin, logAdminAction } from '@/lib/auth';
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
    WHERE NOT EXISTS (
      SELECT 1
      FROM employee_directory_hidden_people hidden
      WHERE hidden.person_id = hrops_people.id
    )
    ORDER BY lower(name), employee_id
  `;
  return Response.json(employees);
}

export async function DELETE() {
  const { admin, error } = await getModuleAdmin('employee-directory');
  if (error) return error;

  const hidden = await sql`
    INSERT INTO employee_directory_hidden_people (person_id)
    SELECT id
    FROM hrops_people
    ON CONFLICT (person_id) DO NOTHING
    RETURNING person_id
  `;
  if (hidden.length) {
    await logAdminAction(admin.email, 'employee_directory.cleared', null, { count: hidden.length });
  }
  return Response.json({ ok: true, cleared: hidden.length });
}
