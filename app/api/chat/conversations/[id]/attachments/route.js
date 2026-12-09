import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain',
  'application/msword', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav',
]);

export async function POST(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id } = await params;
  const conversation = await getChatConversation(id, admin.email);
  if (!conversation) return bad('Conversation not found.', 404);

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return bad('A valid file upload is required.');
  }
  const file = formData.get('file');
  if (!file || typeof file === 'string') return bad('Choose a file to send.');
  if (!file.size || file.size > MAX_FILE_SIZE) return bad('Files must be 15 MB or smaller.');

  const mimeType = (file.type || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(mimeType)) return bad('This file type is not supported.');

  const body = typeof formData.get('caption') === 'string' ? formData.get('caption').trim() : '';
  if (body.length > 4000) return bad('Captions must be 4,000 characters or fewer.');
  const replyToMessageId = formData.get('replyToMessageId') || null;
  if (replyToMessageId && (typeof replyToMessageId !== 'string' || !isChatUuid(replyToMessageId))) {
    return bad('That reply target is invalid.');
  }
  if (replyToMessageId) {
    const replied = await sql`
      SELECT id FROM chat_messages
      WHERE id = ${replyToMessageId}::uuid AND conversation_id = ${conversation.id}
    `;
    if (!replied.length) return bad('The message you are replying to could not be found.', 404);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > MAX_FILE_SIZE) return bad('Files must be 15 MB or smaller.');
  const hex = bytes.toString('hex');
  const filename = (file.name || 'attachment').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || 'attachment';
  const messages = await sql`
    WITH attachment AS (
      INSERT INTO chat_attachments (uploader_email, filename, mime_type, size, data)
      VALUES (${admin.email}, ${filename}, ${mimeType}, ${bytes.length}, decode(${hex}, 'hex'))
      RETURNING id, filename, mime_type, size
    ), new_message AS (
      INSERT INTO chat_messages (conversation_id, sender_email, body, attachment_id, reply_to_message_id)
      SELECT ${conversation.id}, ${admin.email}, ${body}, attachment.id, ${replyToMessageId}::uuid
      FROM attachment
      RETURNING id, sender_email, body, created_at, edited_at, attachment_id, reply_to_message_id
    ), bumped_conversation AS (
      UPDATE chat_conversations
      SET updated_at = (SELECT created_at FROM new_message)
      WHERE id = ${conversation.id}
      RETURNING id
    )
    SELECT new_message.*, attachment.filename AS attachment_filename,
      attachment.mime_type AS attachment_mime_type, attachment.size AS attachment_size
    FROM new_message
    JOIN attachment ON attachment.id = new_message.attachment_id
    JOIN bumped_conversation ON true
  `;
  return Response.json(messages[0], { status: 201 });
}
