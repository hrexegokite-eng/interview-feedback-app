import { bad, getAdmin, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';
import { hashPassword, isValidPassword, MIN_PASSWORD_LENGTH } from '@/lib/password-auth';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request) {
  const admin = await getAdmin();
  if (!admin) return bad('Unauthorized', 401);
  if (admin.role !== 'superadmin') return bad('Super admin access required.', 403);

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!EMAIL.test(email) || email.length > 254) return bad('Enter a valid email address.');
  if (!isValidPassword(password)) return bad(`Temporary passwords must be ${MIN_PASSWORD_LENGTH} to 128 characters long.`);

  const passwordHash = await hashPassword(password);
  const users = await sql`
    WITH new_admin AS (
      INSERT INTO admin_users (email, role, created_by, password_hash, must_change_password)
      VALUES (${email}, 'admin', ${admin.email}, ${passwordHash}, true)
      ON CONFLICT (email) DO UPDATE
        SET password_hash = EXCLUDED.password_hash,
            must_change_password = true
        WHERE admin_users.role = 'admin'
      RETURNING email, role, created_at, created_by, password_hash IS NOT NULL AS has_password, must_change_password
    ), access AS (
      INSERT INTO admin_module_access (admin_email, module_key, enabled)
      SELECT new_admin.email, module.key, module.enabled
      FROM new_admin CROSS JOIN workspace_modules module
      ON CONFLICT (admin_email, module_key) DO NOTHING
      RETURNING admin_email
    )
    SELECT email, role, created_at, created_by, has_password, must_change_password FROM new_admin
  `;
  if (!users.length) return bad('Super admin accounts cannot be changed here.', 409);

  await sql`DELETE FROM admin_password_login_attempts WHERE email = ${email}`;
  await logAdminAction(admin.email, 'admin.password_login_set', email);
  return Response.json(users[0], { status: 201 });
}
