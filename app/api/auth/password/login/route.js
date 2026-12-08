import { createHmac } from 'node:crypto';
import { cookies } from 'next/headers';
import { bad, createSession } from '@/lib/auth';
import { sql } from '@/lib/db';
import { DUMMY_PASSWORD_HASH, MAX_PASSWORD_LENGTH, verifyPassword } from '@/lib/password-auth';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FAILED_ATTEMPTS = 8;

function getClientKey(request) {
  const forwardedIps = request.headers.get('x-forwarded-for')?.split(',').map((ip) => ip.trim()).filter(Boolean) || [];
  const clientIp = request.headers.get('x-real-ip')?.trim() || forwardedIps[forwardedIps.length - 1] || 'unknown';
  return createHmac('sha256', process.env.AUTH_SECRET || 'local-login-rate-key').update(clientIp).digest('hex');
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!EMAIL.test(email) || email.length > 254 || !password || password.length > MAX_PASSWORD_LENGTH) {
    return bad('Invalid email or password.', 401);
  }

  const rows = await sql`
    SELECT role, password_hash, must_change_password
    FROM admin_users
    WHERE email = ${email}
  `;
  const account = rows[0];
  const clientKey = getClientKey(request);
  if (account?.password_hash) {
    const locked = await sql`
      SELECT 1 FROM admin_password_login_attempts
      WHERE email = ${email} AND client_key = ${clientKey} AND locked_until > now()
    `;
    if (locked.length) return bad('Too many failed sign-in attempts. Try again in 15 minutes.', 429);
  }

  const passwordMatches = await verifyPassword(password, account?.password_hash || DUMMY_PASSWORD_HASH);
  if (!account?.password_hash || !passwordMatches) {
    if (account?.password_hash) {
      await sql`
        INSERT INTO admin_password_login_attempts (email, client_key, failed_attempts)
        VALUES (${email}, ${clientKey}, 1)
        ON CONFLICT (email, client_key) DO UPDATE SET
          failed_attempts = CASE
            WHEN admin_password_login_attempts.window_started_at < now() - INTERVAL '15 minutes' THEN 1
            ELSE admin_password_login_attempts.failed_attempts + 1
          END,
          window_started_at = CASE
            WHEN admin_password_login_attempts.window_started_at < now() - INTERVAL '15 minutes' THEN now()
            ELSE admin_password_login_attempts.window_started_at
          END,
          locked_until = CASE
            WHEN admin_password_login_attempts.window_started_at < now() - INTERVAL '15 minutes' THEN NULL
            WHEN admin_password_login_attempts.failed_attempts + 1 >= ${MAX_FAILED_ATTEMPTS} THEN now() + INTERVAL '15 minutes'
            ELSE admin_password_login_attempts.locked_until
          END,
          updated_at = now()
      `;
    }
    return bad('Invalid email or password.', 401);
  }

  await sql`DELETE FROM admin_password_login_attempts WHERE email = ${email} AND client_key = ${clientKey}`;

  const sessionToken = await createSession(email, { name: email.split('@')[0], authMethod: 'password' });
  (await cookies()).set('session', sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  return Response.json({ ok: true, mustChangePassword: Boolean(account.must_change_password) });
}
