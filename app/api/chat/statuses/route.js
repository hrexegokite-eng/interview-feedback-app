import { bad } from '@/lib/auth';
import { getChatAdmin } from '@/lib/chat';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export async function GET() {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  await sql`
    WITH expired AS (
      DELETE FROM chat_statuses
      WHERE created_at <= now() - interval '24 hours'
      RETURNING attachment_id
    )
    DELETE FROM chat_attachments
    WHERE id IN (SELECT attachment_id FROM expired WHERE attachment_id IS NOT NULL)
  `;
  const statuses = await sql`
    SELECT status.id, status.author_email, status.body, status.attachment_id, status.created_at,
      attachment.filename AS attachment_filename
    FROM chat_statuses status
    LEFT JOIN chat_attachments attachment ON attachment.id = status.attachment_id
    WHERE status.created_at > now() - interval '24 hours'
    ORDER BY status.created_at DESC
  `;
  return Response.json({ statuses });
}

export async function POST(request) {
  const { admin, error: accessError } = await getChatAdmin();
  if (accessError) return accessError;

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return bad('A valid status is required.');
  }
  const body = typeof formData.get('body') === 'string' ? formData.get('body').trim() : '';
  if (body.length > 500) return bad('Status text must be 500 characters or fewer.');
  const file = formData.get('file');
  if (file && typeof file !== 'string') {
    const mimeType = (file.type || '').split(';')[0].trim().toLowerCase();
    if (!IMAGE_TYPES.has(mimeType)) return bad('Status images must be PNG, JPEG, GIF, or WebP.');
    if (!file.size || file.size > MAX_IMAGE_SIZE) return bad('Status images must be 10 MB or smaller.');
  }
  if (!body && (!file || typeof file === 'string')) return bad('Add text or choose a photo for your status.');

  let attachmentValues = null;
  if (file && typeof file !== 'string') {
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length > MAX_IMAGE_SIZE) return bad('Status images must be 10 MB or smaller.');
    attachmentValues = {
      filename: (file.name || 'status-image').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || 'status-image',
      mimeType: (file.type || '').split(';')[0].trim().toLowerCase(),
      size: bytes.length,
      hex: bytes.toString('hex'),
    };
  }

  const statuses = await sql`
    WITH attachment AS (
      INSERT INTO chat_attachments (uploader_email, filename, mime_type, size, data)
      SELECT ${admin.email}, ${attachmentValues?.filename || null}, ${attachmentValues?.mimeType || null},
        ${attachmentValues?.size || null}, decode(${attachmentValues?.hex || null}, 'hex')
      WHERE ${Boolean(attachmentValues)}
      RETURNING id
    )
    INSERT INTO chat_statuses (author_email, body, attachment_id)
    VALUES (${admin.email}, ${body}, (SELECT id FROM attachment))
    RETURNING id, author_email, body, attachment_id, created_at
  `;
  return Response.json(statuses[0], { status: 201 });
}
