import { bad } from '@/lib/auth';
import { getChatAdmin, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function DELETE(_request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id } = await params;
  if (!isChatUuid(id)) return bad('Status not found.', 404);
  const deleted = await sql`
    WITH removed AS (
      DELETE FROM chat_statuses
      WHERE id = ${id}::uuid AND author_email = ${admin.email}
      RETURNING attachment_id
    ), deleted_attachment AS (
      DELETE FROM chat_attachments
      WHERE id IN (SELECT attachment_id FROM removed WHERE attachment_id IS NOT NULL)
      RETURNING id
    )
    SELECT attachment_id FROM removed
  `;
  if (!deleted.length) return bad('Status not found.', 404);
  return Response.json({ deleted: true });
}
