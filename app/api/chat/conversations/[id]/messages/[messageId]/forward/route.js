import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;
  const { id, messageId } = await params;
  const sourceConversation = await getChatConversation(id, admin.email);
  if (!sourceConversation || !isChatUuid(messageId)) return bad('Message not found.', 404);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('Choose a conversation to forward to.');
  }
  const targetConversation = await getChatConversation(payload?.conversationId, admin.email);
  if (!targetConversation) return bad('Target conversation not found.', 404);
  if (targetConversation.id === sourceConversation.id) return bad('Choose a different conversation.');

  const sourceMessages = await sql`
    SELECT id FROM chat_messages
    WHERE id = ${messageId}::uuid AND conversation_id = ${sourceConversation.id}
  `;
  if (!sourceMessages.length) return bad('Message not found.', 404);

  const messages = await sql`
    WITH source AS (
      SELECT message.body, message.sender_email, message.attachment_id
      FROM chat_messages message
      WHERE message.id = ${messageId}::uuid
        AND message.conversation_id = ${sourceConversation.id}
    ), copied_attachment AS (
      INSERT INTO chat_attachments (uploader_email, filename, mime_type, size, data)
      SELECT ${admin.email}, attachment.filename, attachment.mime_type, attachment.size, attachment.data
      FROM source
      JOIN chat_attachments attachment ON attachment.id = source.attachment_id
      RETURNING id, filename, mime_type, size
    ), forwarded_message AS (
      INSERT INTO chat_messages (conversation_id, sender_email, body, attachment_id, forwarded_from_email)
      SELECT ${targetConversation.id}, ${admin.email}, source.body,
        (SELECT id FROM copied_attachment), source.sender_email
      FROM source
      RETURNING id, sender_email, body, created_at, edited_at, attachment_id, forwarded_from_email
    ), bumped_conversation AS (
      UPDATE chat_conversations
      SET updated_at = (SELECT created_at FROM forwarded_message)
      WHERE id = ${targetConversation.id}
      RETURNING id
    )
    SELECT forwarded_message.*, copied_attachment.filename AS attachment_filename,
      copied_attachment.mime_type AS attachment_mime_type, copied_attachment.size AS attachment_size
    FROM forwarded_message
    LEFT JOIN copied_attachment ON copied_attachment.id = forwarded_message.attachment_id
    JOIN bumped_conversation ON true
  `;
  if (!messages.length) return bad('Message could not be forwarded.', 404);
  return Response.json(messages[0], { status: 201 });
}
