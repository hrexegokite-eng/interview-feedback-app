import { getAdmin, bad } from '@/lib/auth';


export async function GET() {
  const a = await getAdmin({ allowPasswordChange: true });
  return a
    ? Response.json({ email: a.email, name: a.name, picture: a.picture, role: a.role, mustChangePassword: a.mustChangePassword })
    : bad('Unauthorized', 401);
}
