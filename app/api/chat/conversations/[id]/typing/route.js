import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const { id } = await params;
  const conversation = await getChatConversation(id, admin.email);
  if (!conversation) return bad('Conversation not found.', 404);

  const typers = await sql`
    SELECT user_email
    FROM chat_typing
    WHERE conversation_id = ${conversation.id}
      AND user_email <> ${admin.email}
      AND updated_at > now() - interval '6 seconds'
  `;
  return Response.json({ typers: typers.map((item) => item.user_email) });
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
    return bad('Typing state is required.');
  }

  if (typeof payload?.typing !== 'boolean') return bad('Typing state must be true or false.');
  if (payload.typing) {
    await sql`
      INSERT INTO chat_typing (conversation_id, user_email, updated_at)
      VALUES (${conversation.id}, ${admin.email}, now())
      ON CONFLICT (conversation_id, user_email)
      DO UPDATE SET updated_at = now()
    `;
  } else {
    await sql`
      DELETE FROM chat_typing
      WHERE conversation_id = ${conversation.id} AND user_email = ${admin.email}
    `;
  }
  return Response.json({ ok: true });
}
