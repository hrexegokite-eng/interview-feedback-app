import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';
const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥'];

export async function POST(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id, messageId } = await params;
  const conversation = await getChatConversation(id, admin.email);
  if (!conversation || !isChatUuid(messageId)) return bad('Message not found.', 404);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('Choose a reaction.');
  }
  if (!EMOJIS.includes(payload?.emoji)) return bad('That reaction is not supported.');

  const messages = await sql`
    SELECT id FROM chat_messages
    WHERE id = ${messageId}::uuid AND conversation_id = ${conversation.id}
  `;
  if (!messages.length) return bad('Message not found.', 404);

  const existing = await sql`
    SELECT emoji FROM chat_message_reactions
    WHERE message_id = ${messageId}::uuid AND reactor_email = ${admin.email}
  `;
  if (existing[0]?.emoji === payload.emoji) {
    await sql`
      DELETE FROM chat_message_reactions
      WHERE message_id = ${messageId}::uuid AND reactor_email = ${admin.email}
    `;
  } else {
    await sql`
      INSERT INTO chat_message_reactions (message_id, reactor_email, emoji)
      VALUES (${messageId}::uuid, ${admin.email}, ${payload.emoji})
      ON CONFLICT (message_id, reactor_email)
      DO UPDATE SET emoji = EXCLUDED.emoji, created_at = now()
    `;
  }
  return Response.json({ ok: true });
}
