import { sql } from '@/lib/db';
import { getModuleAdmin } from '@/lib/auth';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getChatAdmin() {
  return getModuleAdmin('team-chat');
}

export async function getChatConversation(id, email) {
  if (!UUID.test(id)) return null;
  const rows = await sql`
    SELECT id, participant_one_email, participant_two_email
    FROM chat_conversations
    WHERE id = ${id}::uuid
      AND (participant_one_email = ${email} OR participant_two_email = ${email})
  `;
  return rows[0] || null;
}

export function isChatUuid(value) {
  return UUID.test(value);
}
