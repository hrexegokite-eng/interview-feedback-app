import { bad } from '@/lib/auth';
import { getChatAdmin } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const [users, conversations] = await Promise.all([
    sql`
      SELECT email
      FROM admin_users
      WHERE email <> ${admin.email}
      ORDER BY lower(email), email
    `,
    sql`
      SELECT
        conversation.id,
        other.email AS participant_email,
        latest.body AS last_message,
        latest.created_at AS last_message_at,
        unread.latest_body AS last_unread_message,
        COALESCE(unread.count, 0)::int AS unread_count
      FROM chat_conversations conversation
      JOIN admin_users other
        ON other.email = CASE
          WHEN conversation.participant_one_email = ${admin.email}
            THEN conversation.participant_two_email
          ELSE conversation.participant_one_email
        END
      LEFT JOIN LATERAL (
        SELECT body, created_at
        FROM chat_messages
        WHERE conversation_id = conversation.id
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT
          count(*) AS count,
          (array_agg(message.body ORDER BY message.created_at DESC, message.id DESC))[1] AS latest_body
        FROM chat_messages message
        WHERE message.conversation_id = conversation.id
          AND message.sender_email <> ${admin.email}
          AND message.created_at > COALESCE(
            CASE
              WHEN conversation.participant_one_email = ${admin.email}
                THEN conversation.participant_one_read_at
              ELSE conversation.participant_two_read_at
            END,
            '-infinity'::timestamptz
          )
      ) unread ON true
      WHERE conversation.participant_one_email = ${admin.email}
        OR conversation.participant_two_email = ${admin.email}
      ORDER BY conversation.updated_at DESC, conversation.id
    `,
  ]);

  return Response.json({ email: admin.email, users, conversations });
}

export async function POST(request) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('A valid recipient email is required.');
  }

  const recipientEmail = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!recipientEmail || recipientEmail === admin.email) return bad('Choose another workspace user.');

  const recipients = await sql`SELECT email FROM admin_users WHERE email = ${recipientEmail}`;
  if (!recipients.length) return bad('That workspace user could not be found.', 404);

  const [participantOne, participantTwo] = [admin.email, recipientEmail].sort();
  const conversations = await sql`
    INSERT INTO chat_conversations (participant_one_email, participant_two_email)
    VALUES (${participantOne}, ${participantTwo})
    ON CONFLICT (participant_one_email, participant_two_email) DO UPDATE
      SET updated_at = chat_conversations.updated_at
    RETURNING id
  `;

  return Response.json({ id: conversations[0].id }, { status: 201 });
}
