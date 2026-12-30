import { getModuleAdmin, bad } from '@/lib/auth';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { error } = await getModuleAdmin('recruitment');
  if (error) return error;
  const rows = await sql`
    select a.*, j.title as job_title
    from recruitment_applications a
    join recruitment_jobs j on j.id = a.job_id
    order by a.created_at desc
  `;
  return Response.json(rows);
}

export async function POST(req) {
  const form = await req.formData().catch(() => null);
  if (!form) return bad('A valid application form is required.');
  const token = typeof form.get('token') === 'string' ? form.get('token') : '';
  const fullName = typeof form.get('fullName') === 'string' ? form.get('fullName').trim() : '';
  const email = typeof form.get('email') === 'string' ? form.get('email').trim().toLowerCase() : '';
  const phone = typeof form.get('phone') === 'string' ? form.get('phone').trim() : '';
  const coverLetter = typeof form.get('coverLetter') === 'string' ? form.get('coverLetter').trim() : '';
  const file = form.get('cv');
  if (!token || !fullName || fullName.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return bad('Enter your name and a valid email address.');
  }
  if (!file || typeof file === 'string') return bad('Attach your CV or resume.');
  if (file.size > 10 * 1024 * 1024) return bad('CV files must be 10 MB or smaller.');
  const allowed = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  if (!allowed.includes(file.type)) return bad('Upload a PDF, DOC, or DOCX CV.');
  const jobs = await sql`select id, status, closing_date from recruitment_jobs where token = ${token}`;
  if (!jobs.length) return bad('Job post not found.', 404);
  if (jobs[0].status !== 'open') return bad('This job is no longer accepting applications.', 409);
  if (jobs[0].closing_date && new Date(`${jobs[0].closing_date}T23:59:59`) < new Date()) {
    return bad('The application closing date has passed.', 409);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const hex = bytes.toString('hex');
  const uploads = await sql`
    insert into uploads (filename, mime_type, size, data)
    values (${file.name || 'resume.pdf'}, ${file.type}, ${file.size}, decode(${hex}, 'hex'))
    returning id
  `;
  const rows = await sql`
    insert into recruitment_applications (job_id, full_name, email, phone, cover_letter, cv_upload_id, cv_filename)
    values (${jobs[0].id}, ${fullName}, ${email}, ${phone.slice(0, 50)}, ${coverLetter.slice(0, 5000)}, ${uploads[0].id}, ${file.name || 'resume.pdf'})
    returning id
  `;
  return Response.json({ id: rows[0].id }, { status: 201 });
}
