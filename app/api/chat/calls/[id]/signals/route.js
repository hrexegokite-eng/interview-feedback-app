import { bad } from '@/lib/auth';
import { getChatAdmin, isChatUuid } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

async function getCall(id, email) {
  if (!isChatUuid(id)) return null;
  const rows = await sql`
    SELECT id, caller_email, callee_email, status
    FROM chat_calls
    WHERE id = ${id}::uuid
      AND (caller_email = ${email} OR callee_email = ${email})
  `;
  return rows[0] || null;
}

export async function GET(_request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;
  const { id } = await params;
  const call = await getCall(id, admin.email);
  if (!call) return bad('Call not found.', 404);

  const signals = await sql`
    SELECT id, signal, created_at
    FROM chat_call_signals
    WHERE call_id = ${call.id} AND sender_email <> ${admin.email}
    ORDER BY created_at, id
    LIMIT 100
  `;
  return Response.json({ signals });
}

export async function POST(request, { params }) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;
  const { id } = await params;
  const call = await getCall(id, admin.email);
  if (!call || !['ringing', 'accepted'].includes(call.status)) return bad('Call is no longer active.', 404);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return bad('Call signal is required.');
  }
  const signal = payload?.signal;
  if (!signal || !['offer', 'answer', 'candidate'].includes(signal.type)) {
    return bad('That call signal is not supported.');
  }
  if (JSON.stringify(signal).length > 20000) return bad('Call signal is too large.');
  if (signal.type === 'candidate' && typeof signal.candidate?.candidate !== 'string') {
    return bad('ICE candidate is invalid.');
  }
  if (['offer', 'answer'].includes(signal.type)
    && (!['offer', 'answer'].includes(signal.description?.type) || typeof signal.description.sdp !== 'string')) {
    return bad('Call description is invalid.');
  }

  const rows = await sql`
    INSERT INTO chat_call_signals (call_id, sender_email, signal)
    VALUES (${call.id}, ${admin.email}, ${JSON.stringify(signal)}::jsonb)
    RETURNING id
  `;
  return Response.json({ id: rows[0].id }, { status: 201 });
}
