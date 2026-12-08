import { getModuleAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;

  const notifications = await sql`
    SELECT id, ticket_id, ticket_title, assigned_by, created_at
    FROM hrops_ticket_notifications
    WHERE recipient_email = ${admin.email} AND dismissed_at IS NULL
    ORDER BY created_at DESC
    LIMIT 20
  `;
  return Response.json(notifications);
}
