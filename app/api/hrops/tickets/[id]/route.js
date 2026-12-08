import { bad, getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';
import { readHropsTicket } from '@/lib/hrops-tickets';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
  const { error } = await getModuleAdmin('hrops');
  if (error) return error;

  const { id } = await params;
  if (!UUID.test(id)) return bad('Invalid ticket.');
  const parsed = await readHropsTicket(request, true);
  if (parsed.error) return bad(parsed.error);
  const { title, description, dueDate, priority, status } = parsed.data;
  const tickets = await sql`
    UPDATE hrops_tickets
    SET title = ${title},
        description = ${description},
        due_date = ${dueDate}::date,
        priority = ${priority},
        status = ${status},
        updated_at = now(),
        completed_at = CASE
          WHEN ${status} = 'completed' THEN COALESCE(completed_at, now())
          ELSE NULL
        END
    WHERE id = ${id}::uuid
    RETURNING id, title, description, due_date, priority, status, created_by, created_at, updated_at, completed_at
  `;
  if (!tickets.length) return bad('Ticket not found.', 404);
  return Response.json(tickets[0]);
}
