import { bad } from '@/lib/auth';
import { getChatAdmin, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id } = await params;
  if (!isChatUuid(id)) return bad('Attachment not found.', 404);

  const rows = await sql`
    SELECT attachment.filename, attachment.mime_type, attachment.size,
      encode(attachment.data, 'base64') AS base64_data
    FROM chat_attachments attachment
    WHERE attachment.id = ${id}::uuid
      AND (
        EXISTS (
          SELECT 1
          FROM chat_messages message
          JOIN chat_conversations conversation ON conversation.id = message.conversation_id
          WHERE message.attachment_id = attachment.id
            AND (conversation.participant_one_email = ${admin.email}
              OR conversation.participant_two_email = ${admin.email})
        )
        OR EXISTS (
          SELECT 1 FROM chat_statuses status
          WHERE status.attachment_id = attachment.id
            AND status.created_at > now() - interval '24 hours'
        )
      )
  `;
  if (!rows.length) return bad('Attachment not found.', 404);

  const file = rows[0];
  const buffer = Buffer.from(file.base64_data, 'base64');
  const inline = file.mime_type.startsWith('image/') || file.mime_type.startsWith('audio/');
  const filename = encodeURIComponent(file.filename);
  return new Response(buffer, {
    headers: {
      'Content-Type': file.mime_type,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
