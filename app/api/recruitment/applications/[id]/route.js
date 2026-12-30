import { getModuleAdmin, bad, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';

export async function PATCH(req, { params }) {
  const { admin, error } = await getModuleAdmin('recruitment');
  if (error) return error;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const status = body?.status;
  if (!['new', 'reviewed', 'shortlisted', 'rejected'].includes(status)) {
    return bad('Choose a valid application status.');
  }
  const rows = await sql`
    update recruitment_applications
    set status = ${status}
    where id = ${id}::uuid
    returning id, status
  `;
  if (!rows.length) return bad('Application not found.', 404);
  await logAdminAction(admin.email, 'recruitment.application_status_changed', id, { status });
  return Response.json(rows[0]);
}
