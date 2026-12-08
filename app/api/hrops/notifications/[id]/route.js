import { bad, getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function PATCH(_request, { params }) {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  const { id } = await params;
  if (!UUID.test(id)) return bad('Notification not found.', 404);
  const notifications = await sql`
    UPDATE hrops_ticket_notifications
    SET dismissed_at = COALESCE(dismissed_at, now())
    WHERE id = ${id}::uuid AND recipient_email = ${admin.email}
    RETURNING id
  `;
  if (!notifications.length) return bad('Notification not found.', 404);
  return Response.json({ ok: true });
}
