import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id } = await params;
  const conversation = await getChatConversation(id, admin.email);
  if (!conversation) return bad('Conversation not found.', 404);

  await sql`
    UPDATE chat_conversations conversation
    SET participant_one_read_at = CASE
          WHEN participant_one_email = ${admin.email} THEN now()
          ELSE participant_one_read_at
        END,
        participant_two_read_at = CASE
          WHEN participant_two_email = ${admin.email} THEN now()
          ELSE participant_two_read_at
        END
    WHERE id = ${conversation.id}
      AND EXISTS (
        SELECT 1
        FROM chat_messages incoming
        WHERE incoming.conversation_id = conversation.id
          AND incoming.sender_email <> ${admin.email}
          AND incoming.created_at > COALESCE(
            CASE
              WHEN conversation.participant_one_email = ${admin.email}
                THEN conversation.participant_one_read_at
              ELSE conversation.participant_two_read_at
            END,
            '-infinity'::timestamptz
          )
      )
  `;
  await sql`
    UPDATE chat_messages
    SET delivered_at = now()
    WHERE conversation_id = ${conversation.id}
      AND sender_email <> ${admin.email}
      AND delivered_at IS NULL
  `;

  const messages = await sql`
    SELECT
      message.id,
      message.sender_email,
      message.body,
      message.created_at,
      message.edited_at,
      message.delivered_at,
      message.attachment_id,
      attachment.filename AS attachment_filename,
      attachment.mime_type AS attachment_mime_type,
      attachment.size AS attachment_size,
      message.reply_to_message_id,
      replied.body AS reply_to_body,
      replied.sender_email AS reply_to_sender_email,
      message.forwarded_from_email,
      CASE
        WHEN message.sender_email <> ${admin.email} THEN NULL
        WHEN COALESCE(
          CASE
            WHEN conversation.participant_one_email = ${admin.email}
              THEN conversation.participant_two_read_at
            ELSE conversation.participant_one_read_at
          END,
          '-infinity'::timestamptz
        ) >= message.created_at THEN 'read'
        WHEN message.delivered_at IS NOT NULL THEN 'delivered'
        ELSE 'sent'
      END AS receipt_status,
      COALESCE((
        SELECT json_agg(json_build_object('emoji', reaction.emoji, 'email', reaction.reactor_email)
          ORDER BY reaction.created_at)
        FROM chat_message_reactions reaction
        WHERE reaction.message_id = message.id
      ), '[]'::json) AS reactions
    FROM chat_messages message
    JOIN chat_conversations conversation ON conversation.id = message.conversation_id
    LEFT JOIN chat_attachments attachment ON attachment.id = message.attachment_id
    LEFT JOIN chat_messages replied ON replied.id = message.reply_to_message_id
    WHERE message.conversation_id = ${conversation.id}
    ORDER BY message.created_at DESC, message.id DESC
    LIMIT 100
  `;
  return Response.json({ messages: messages.reverse() });
}

export async function POST(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id } = await params;
  const conversation = await getChatConversation(id, admin.email);
  if (!conversation) return bad('Conversation not found.', 404);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('A valid message is required.');
  }

  const body = typeof payload?.body === 'string' ? payload.body.trim() : '';
  if (!body) return bad('Write a message before sending.');
  if (body.length > 4000) return bad('Messages must be 4,000 characters or fewer.');
  const replyToMessageId = payload?.replyToMessageId || null;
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

  const messages = await sql`
    WITH new_message AS (
      INSERT INTO chat_messages (conversation_id, sender_email, body, reply_to_message_id)
      VALUES (${conversation.id}, ${admin.email}, ${body}, ${replyToMessageId}::uuid)
      RETURNING id, sender_email, body, created_at, edited_at
    ), bumped_conversation AS (
      UPDATE chat_conversations
      SET updated_at = (SELECT created_at FROM new_message)
      WHERE id = ${conversation.id}
      RETURNING id
    )
    SELECT new_message.*
    FROM new_message
    JOIN bumped_conversation ON true
  `;

  return Response.json(messages[0], { status: 201 });
}
