const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES = ['open', 'in_progress', 'completed'];

export async function readHropsTicket(request, includeStatus) {
  let body;
  try {
    body = await request.json();
  } catch {
    return { error: 'Send ticket details as valid JSON.' };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Send ticket details as a JSON object.' };

  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (body.description !== undefined && typeof body.description !== 'string') {
    return { error: 'Ticket details must be text.' };
  }
  const description = body.description?.trim() || '';
  const dueDate = typeof body?.dueDate === 'string' ? body.dueDate : '';
  const priority = includeStatus ? body.priority : body.priority || 'medium';
  const status = includeStatus ? body.status : 'open';
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? new Date(`${dueDate}T00:00:00.000Z`) : null;

  if (!title || title.length > 160) return { error: 'Enter a ticket title (up to 160 characters).' };
  if (description.length > 4000) return { error: 'Ticket details must be 4,000 characters or fewer.' };
  if (!parsedDate || Number(dueDate.slice(0, 4)) < 1 || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dueDate) {
    return { error: 'Choose a valid due date.' };
  }
  if (!PRIORITIES.includes(priority)) return { error: 'Choose a valid ticket priority.' };
  if (includeStatus && !STATUSES.includes(status)) return { error: 'Choose a valid ticket status.' };

  return { data: { title, description, dueDate, priority, status } };
}
