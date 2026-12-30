import { sql } from '@/lib/db';
import { bad } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  const { token } = await params;
  const rows = await sql`
    select id, title, location, employment_type, description, requirements, closing_date, status
    from recruitment_jobs where token = ${token}
  `;
  if (!rows.length) return bad('Job post not found.', 404);
  return Response.json(rows[0]);
}
