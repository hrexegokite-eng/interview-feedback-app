import { bad, getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';
import { readHropsTicket } from '@/lib/hrops-tickets';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { error } = await getModuleAdmin('hrops');
  if (error) return error;

  const tickets = await sql`
    SELECT id, title, description, due_date, priority, status, created_by, created_at, updated_at, completed_at
    FROM hrops_tickets
    ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, due_date ASC, created_at DESC
  `;
  return Response.json(tickets);
}

export async function POST(request) {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  const parsed = await readHropsTicket(request, false);
  if (parsed.error) return bad(parsed.error);
  const { title, description, dueDate, priority } = parsed.data;
  const tickets = await sql`
    INSERT INTO hrops_tickets (title, description, due_date, priority, created_by)
    VALUES (${title}, ${description}, ${dueDate}::date, ${priority}, ${admin.email})
    RETURNING id, title, description, due_date, priority, status, created_by, created_at, updated_at, completed_at
  `;
  return Response.json(tickets[0], { status: 201 });
}
