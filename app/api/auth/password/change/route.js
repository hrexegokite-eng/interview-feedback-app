import { bad, getAdmin, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';
import { hashPassword, isValidPassword, MIN_PASSWORD_LENGTH, verifyPassword } from '@/lib/password-auth';

export async function POST(request) {
  const admin = await getAdmin({ allowPasswordChange: true });
  if (!admin) return bad('Unauthorized', 401);

  const body = await request.json().catch(() => null);
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
  if (!currentPassword || currentPassword.length > 128) return bad('Enter your current password.');
  if (!isValidPassword(newPassword)) return bad(`New passwords must be ${MIN_PASSWORD_LENGTH} to 128 characters long.`);
  if (currentPassword === newPassword) return bad('Choose a new password different from your temporary password.');

  const accounts = await sql`SELECT password_hash FROM admin_users WHERE email = ${admin.email}`;
  if (!accounts[0]?.password_hash) return bad('Password sign-in is not enabled for this account.', 409);

  const passwordMatches = await verifyPassword(currentPassword, accounts[0].password_hash);
  if (!passwordMatches) return bad('Current password is incorrect.', 401);

  const passwordHash = await hashPassword(newPassword);
  await sql`
    UPDATE admin_users
    SET password_hash = ${passwordHash}, must_change_password = false
    WHERE email = ${admin.email}
  `;
  await logAdminAction(admin.email, 'admin.password_changed');
  return Response.json({ ok: true });
}
