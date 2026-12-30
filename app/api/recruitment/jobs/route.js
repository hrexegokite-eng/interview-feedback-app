import { getModuleAdmin, bad, logAdminAction } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { admin, error } = await getModuleAdmin('recruitment');
  if (error) return error;
  const jobs = await sql`
    select j.*, count(a.id)::int as application_count
    from recruitment_jobs j
    left join recruitment_applications a on a.job_id = j.id
    group by j.id
    order by j.created_at desc
  `;
  return Response.json(jobs);
}

export async function POST(req) {
  const { admin, error } = await getModuleAdmin('recruitment');
  if (error) return error;
  const body = await req.json().catch(() => null);
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (!title || title.length > 200 || !description || description.length > 10000) {
    return bad('Enter a job title and description within the length limits.');
  }
  const location = typeof body?.location === 'string' ? body.location.trim().slice(0, 200) : '';
  const employmentType = typeof body?.employmentType === 'string' ? body.employmentType.trim().slice(0, 100) : '';
  const requirements = typeof body?.requirements === 'string' ? body.requirements.trim().slice(0, 10000) : '';
  const closingDate = /^\d{4}-\d{2}-\d{2}$/.test(body?.closingDate || '') ? body.closingDate : null;
  const rows = await sql`
    insert into recruitment_jobs (title, location, employment_type, description, requirements, closing_date, created_by)
    values (${title}, ${location}, ${employmentType}, ${description}, ${requirements}, ${closingDate}::date, ${admin.email})
    returning *
  `;
  await logAdminAction(admin.email, 'recruitment.job_created', rows[0].id, { title });
  return Response.json({ ...rows[0], application_count: 0 }, { status: 201 });
}
