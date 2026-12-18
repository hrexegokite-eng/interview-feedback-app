import { bad, getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';
import { canAccessHropsTicket, isHropsAdmin, readHropsTicket } from '@/lib/hrops-tickets';
import { syncTicketToGoogle } from '@/lib/hrops-google-tasks';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  const { id } = await params;
  if (!UUID.test(id)) return bad('Invalid ticket.');
  if (!(await canAccessHropsTicket(id, admin))) return bad('Ticket not found.', 404);
  const parsed = await readHropsTicket(request, true);
  if (parsed.error) return bad(parsed.error);
  const { title, description, dueDate, priority, status, assignedTo, assignedToProvided } = parsed.data;
  if (assignedToProvided && assignedTo && !(await isHropsAdmin(assignedTo))) {
    return bad('Choose an admin with HROps access as the assignee.');
  }
  const tickets = await sql`
    WITH previous_ticket AS (
      SELECT assigned_to FROM hrops_tickets WHERE id = ${id}::uuid
    ), updated_ticket AS (
      UPDATE hrops_tickets
      SET title = ${title},
          description = ${description},
          due_date = ${dueDate}::date,
          priority = ${priority},
          status = ${status},
          assigned_to = CASE WHEN ${assignedToProvided} THEN ${assignedTo} ELSE assigned_to END,
          updated_at = now(),
          completed_at = CASE
            WHEN ${status} = 'completed' THEN COALESCE(completed_at, now())
            ELSE NULL
          END
      WHERE id = ${id}::uuid
      RETURNING id, title, description, due_date, priority, status, created_by, assigned_to, created_at, updated_at, completed_at
    ), assignment_notification AS (
      INSERT INTO hrops_ticket_notifications (ticket_id, recipient_email, ticket_title, assigned_by)
      SELECT updated.id, updated.assigned_to, updated.title, ${admin.email}
      FROM updated_ticket updated
      CROSS JOIN previous_ticket previous
      WHERE updated.assigned_to IS NOT NULL
        AND updated.assigned_to IS DISTINCT FROM previous.assigned_to
        AND updated.assigned_to <> ${admin.email}
      RETURNING id
    )
    SELECT * FROM updated_ticket
  `;
  if (!tickets.length) return bad('Ticket not found.', 404);
  const googleSync = await syncTicketToGoogle(admin, tickets[0]);
  if (googleSync.error) tickets[0].google_sync_error = googleSync.error;
  else tickets[0].google_synced = true;
  return Response.json(tickets[0]);
}
