import { bad } from '@/lib/auth';
import { getChatAdmin, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function PATCH(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;
  const { id } = await params;
  if (!isChatUuid(id)) return bad('Call not found.', 404);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('Choose an action for this call.');
  }
  const action = payload?.action;
  if (!['accept', 'reject', 'end'].includes(action)) return bad('That call action is not supported.');

  const calls = action === 'accept' || action === 'reject'
    ? await sql`
      UPDATE chat_calls
      SET status = ${action === 'accept' ? 'accepted' : 'rejected'},
          updated_at = now(),
          ended_at = CASE WHEN ${action === 'reject'} THEN now() ELSE ended_at END
      WHERE id = ${id}::uuid AND callee_email = ${admin.email} AND status = 'ringing'
      RETURNING id, conversation_id, caller_email, callee_email, mode, status, created_at
    `
    : await sql`
      UPDATE chat_calls
      SET status = 'ended', updated_at = now(), ended_at = now()
      WHERE id = ${id}::uuid
        AND (caller_email = ${admin.email} OR callee_email = ${admin.email})
        AND status IN ('ringing', 'accepted')
      RETURNING id, conversation_id, caller_email, callee_email, mode, status, created_at
    `;
  if (!calls.length) return bad('Call is no longer available.', 404);
  return Response.json(calls[0]);
}
