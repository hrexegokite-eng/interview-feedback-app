import { bad } from '@/lib/auth';
import { getChatAdmin, getChatConversation } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  await sql`
    UPDATE chat_calls
    SET status = CASE WHEN status = 'ringing' THEN 'missed' ELSE 'ended' END,
        ended_at = now(), updated_at = now()
    WHERE status IN ('ringing', 'accepted')
      AND ((status = 'ringing' AND created_at < now() - interval '45 seconds')
        OR (status = 'accepted' AND updated_at < now() - interval '60 seconds'))
  `;
  await sql`
    UPDATE chat_calls
    SET updated_at = now()
    WHERE status IN ('ringing', 'accepted')
      AND (caller_email = ${admin.email} OR callee_email = ${admin.email})
  `;
  const calls = await sql`
    SELECT id, conversation_id, caller_email, callee_email, mode, status, created_at
    FROM chat_calls
    WHERE status IN ('ringing', 'accepted')
      AND (caller_email = ${admin.email} OR callee_email = ${admin.email})
    ORDER BY created_at DESC
  `;
  return Response.json({ email: admin.email, calls });
}

export async function POST(request) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('Call details are required.');
  }
  if (!['audio', 'video'].includes(payload?.mode)) return bad('Choose an audio or video call.');
  const conversation = await getChatConversation(payload?.conversationId, admin.email);
  if (!conversation) return bad('Conversation not found.', 404);

  const active = await sql`
    SELECT id FROM chat_calls
    WHERE conversation_id = ${conversation.id} AND status IN ('ringing', 'accepted')
      AND updated_at > now() - interval '60 seconds'
    LIMIT 1
  `;
  if (active.length) return bad('There is already an active call in this conversation.', 409);

  const calleeEmail = conversation.participant_one_email === admin.email
    ? conversation.participant_two_email
    : conversation.participant_one_email;
  const calls = await sql`
    INSERT INTO chat_calls (conversation_id, caller_email, callee_email, mode)
    VALUES (${conversation.id}, ${admin.email}, ${calleeEmail}, ${payload.mode})
    RETURNING id, conversation_id, caller_email, callee_email, mode, status, created_at
  `;
  return Response.json(calls[0], { status: 201 });
}
