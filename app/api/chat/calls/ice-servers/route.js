import { createHmac } from 'node:crypto';
import { bad } from '@/lib/auth';
import { getChatAdmin } from '@/lib/chat';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  const iceServers = [];
  const stunUrls = (process.env.CHAT_STUN_URL || 'stun:stun.l.google.com:19302')
    .split(',').map((url) => url.trim()).filter(Boolean);
  if (stunUrls.length) iceServers.push({ urls: stunUrls });

  const turnUrls = (process.env.CHAT_TURN_URL || '').split(',').map((url) => url.trim()).filter(Boolean);
  const turnSecret = process.env.CHAT_TURN_SHARED_SECRET;
  if (turnUrls.length && turnSecret) {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const username = `${expiresAt}:${admin.email}`;
    const credential = createHmac('sha1', turnSecret).update(username).digest('base64');
    iceServers.push({ urls: turnUrls, username, credential });
  }
  return Response.json({ iceServers });
}
