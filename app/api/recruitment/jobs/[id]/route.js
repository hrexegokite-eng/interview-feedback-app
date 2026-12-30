import { getModuleAdmin, bad, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';

export async function PATCH(req, { params }) {
  const { admin, error } = await getModuleAdmin('recruitment');
  if (error) return error;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const status = body?.status;
  if (!['open', 'closed'].includes(status)) return bad('Choose a valid job status.');
  const rows = await sql`
    update recruitment_jobs set status = ${status}, updated_at = now()
    where id = ${id}::uuid returning *
  `;
  if (!rows.length) return bad('Job not found.', 404);
  await logAdminAction(admin.email, 'recruitment.job_status_changed', id, { status });
  return Response.json(rows[0]);
}
