import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

async function getMessageContext(params, email) {
  const { id, messageId } = await params;
  if (!isChatUuid(messageId)) return null;
  const conversation = await getChatConversation(id, email);
  return conversation ? { conversation, messageId } : null;
}

export async function PATCH(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const context = await getMessageContext(params, admin.email);
  if (!context) return bad('Message not found.', 404);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('A valid message is required.');
  }

  const body = typeof payload?.body === 'string' ? payload.body.trim() : '';
  if (!body) return bad('Write a message before saving.');
  if (body.length > 4000) return bad('Messages must be 4,000 characters or fewer.');

  const messages = await sql`
    UPDATE chat_messages
    SET body = ${body}, edited_at = now()
    WHERE id = ${context.messageId}::uuid
      AND conversation_id = ${context.conversation.id}
      AND sender_email = ${admin.email}
    RETURNING id, sender_email, body, created_at, edited_at
  `;
  if (!messages.length) return bad('Message not found.', 404);
  return Response.json(messages[0]);
}

export async function DELETE(_request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const context = await getMessageContext(params, admin.email);
  if (!context) return bad('Message not found.', 404);

  const deleted = await sql`
    WITH removed AS (
      DELETE FROM chat_messages
      WHERE id = ${context.messageId}::uuid
        AND conversation_id = ${context.conversation.id}
        AND sender_email = ${admin.email}
      RETURNING conversation_id, attachment_id
    ), deleted_attachment AS (
      DELETE FROM chat_attachments
      WHERE id IN (SELECT attachment_id FROM removed WHERE attachment_id IS NOT NULL)
      RETURNING id
    ), updated_conversation AS (
      UPDATE chat_conversations conversation
      SET updated_at = COALESCE(
        (SELECT max(message.created_at)
         FROM chat_messages message
         WHERE message.conversation_id = conversation.id
           AND message.id <> ${context.messageId}::uuid),
        conversation.created_at
      )
      FROM removed
      WHERE conversation.id = removed.conversation_id
      RETURNING conversation.id
    )
    SELECT id FROM updated_conversation
  `;
  if (!deleted.length) return bad('Message not found.', 404);
  return Response.json({ deleted: true });
}
