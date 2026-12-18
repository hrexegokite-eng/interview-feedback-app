import { bad, getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';
import { isHropsAdmin, listHropsAssignees, readHropsTicket } from '@/lib/hrops-tickets';
import { syncTicketToGoogle } from '@/lib/hrops-google-tasks';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  const tickets = admin.role === 'superadmin'
    ? await sql`
      SELECT id, title, description, due_date, priority, status, created_by, assigned_to, created_at, updated_at, completed_at
      FROM hrops_tickets
      ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, due_date ASC, created_at DESC
    `
    : await sql`
      WITH RECURSIVE ticket_hierarchy(ticket_id, owner_email) AS (
        SELECT id, created_by FROM hrops_tickets WHERE created_by IS NOT NULL
        UNION
        SELECT id, assigned_to FROM hrops_tickets WHERE assigned_to IS NOT NULL
        UNION
        SELECT hierarchy.ticket_id, account.manager_email
        FROM ticket_hierarchy hierarchy
        JOIN admin_users account ON account.email = hierarchy.owner_email
        WHERE account.manager_email IS NOT NULL
      )
      SELECT id, title, description, due_date, priority, status, created_by, assigned_to, created_at, updated_at, completed_at
      FROM hrops_tickets
      WHERE id IN (SELECT ticket_id FROM ticket_hierarchy WHERE owner_email = ${admin.email})
      ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, due_date ASC, created_at DESC
    `;
  const assignees = await listHropsAssignees();
  const googleTasksConnected = !!(admin.googleAccessToken || admin.googleRefreshToken);
  return Response.json({ tickets, assignees, googleTasksConnected });
}

export async function POST(request) {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  const parsed = await readHropsTicket(request, false);
  if (parsed.error) return bad(parsed.error);
  const { title, description, dueDate, priority } = parsed.data;
  const assignedTo = parsed.data.assignedToProvided ? parsed.data.assignedTo : admin.email;
  if (assignedTo && !(await isHropsAdmin(assignedTo))) return bad('Choose an admin with HROps access as the assignee.');
  const tickets = await sql`
    WITH new_ticket AS (
      INSERT INTO hrops_tickets (title, description, due_date, priority, created_by, assigned_to)
      VALUES (${title}, ${description}, ${dueDate}::date, ${priority}, ${admin.email}, ${assignedTo})
      RETURNING id, title, description, due_date, priority, status, created_by, assigned_to, created_at, updated_at, completed_at
    ), assignment_notification AS (
      INSERT INTO hrops_ticket_notifications (ticket_id, recipient_email, ticket_title, assigned_by)
      SELECT id, assigned_to, title, ${admin.email}
      FROM new_ticket
      WHERE assigned_to IS NOT NULL AND assigned_to <> created_by
      RETURNING id
    )
    SELECT * FROM new_ticket
  `;
  const googleSync = await syncTicketToGoogle(admin, tickets[0]);
  if (!googleSync.error) tickets[0].google_synced = true;
  else tickets[0].google_sync_error = googleSync.error;
  return Response.json(tickets[0], { status: 201 });
}
