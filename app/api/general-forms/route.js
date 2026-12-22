import { sql } from '@/lib/db';
import { bad } from '@/lib/auth';

const TSHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export async function POST(req) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return bad('Invalid form submission.');
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 150) : '';
  const department = typeof body.department === 'string' ? body.department.trim().slice(0, 150) : '';
  const tshirtSize = typeof body.tshirtSize === 'string' ? body.tshirtSize.trim() : '';

  if (!fullName || !department) {
    return bad('Enter your full name and department.');
  }
  if (!TSHIRT_SIZES.includes(tshirtSize)) {
    return bad('Choose a valid T-shirt size.');
  }

  await sql`
    insert into general_form_submissions (full_name, department, tshirt_size)
    values (${fullName}, ${department}, ${tshirtSize})
  `;

  return Response.json({ ok: true });
}
