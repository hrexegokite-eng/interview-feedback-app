import { getAdmin, bad } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function getConversation(id, email) {
  if (!UUID.test(id)) return null;
  const rows = await sql`
    SELECT id, participant_one_email, participant_two_email
    FROM chat_conversations
    WHERE id = ${id}::uuid
      AND (participant_one_email = ${email} OR participant_two_email = ${email})
  `;
  return rows[0] || null;
}

export async function GET(_request, { params }) {
  const admin = await getAdmin();
  if (!admin) return bad('Unauthorized', 401);

  const { id } = await params;
  const conversation = await getConversation(id, admin.email);
  if (!conversation) return bad('Conversation not found.', 404);

  await sql`
    UPDATE chat_conversations
    SET participant_one_read_at = CASE
          WHEN participant_one_email = ${admin.email} THEN now()
          ELSE participant_one_read_at
        END,
        participant_two_read_at = CASE
          WHEN participant_two_email = ${admin.email} THEN now()
          ELSE participant_two_read_at
        END
    WHERE id = ${conversation.id}
  `;

  const messages = await sql`
    SELECT id, sender_email, body, created_at
    FROM chat_messages
    WHERE conversation_id = ${conversation.id}
    ORDER BY created_at DESC, id DESC
    LIMIT 100
  `;
  return Response.json({ messages: messages.reverse() });
}

export async function POST(request, { params }) {
  const admin = await getAdmin();
  if (!admin) return bad('Unauthorized', 401);

  const { id } = await params;
  const conversation = await getConversation(id, admin.email);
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

  const messages = await sql`
    WITH new_message AS (
      INSERT INTO chat_messages (conversation_id, sender_email, body)
      VALUES (${conversation.id}, ${admin.email}, ${body})
      RETURNING id, sender_email, body, created_at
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
