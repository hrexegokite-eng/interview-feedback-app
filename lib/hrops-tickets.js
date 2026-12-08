import { sql } from '@/lib/db';

const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES = ['open', 'in_progress', 'completed'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function isHropsAdmin(email) {
  const rows = await sql`
    SELECT 1
    FROM admin_users u
    JOIN workspace_modules m ON m.key = 'hrops' AND m.enabled = true
    LEFT JOIN admin_module_access a ON a.admin_email = u.email AND a.module_key = m.key
    WHERE u.email = ${email}
      AND (u.role = 'superadmin' OR a.enabled = true)
  `;
  return rows.length > 0;
}

export async function listHropsAssignees() {
  return sql`
    SELECT u.email
    FROM admin_users u
    JOIN workspace_modules m ON m.key = 'hrops' AND m.enabled = true
    LEFT JOIN admin_module_access a ON a.admin_email = u.email AND a.module_key = m.key
    WHERE u.role = 'superadmin' OR a.enabled = true
    ORDER BY lower(u.email)
  `;
}

export async function canAccessHropsTicket(id, admin) {
  if (admin.role === 'superadmin') return true;
  const rows = await sql`
    WITH RECURSIVE ticket_hierarchy(ticket_id, owner_email) AS (
      SELECT id, created_by FROM hrops_tickets WHERE created_by IS NOT NULL
      UNION
      SELECT id, assigned_to FROM hrops_tickets WHERE assigned_to IS NOT NULL
      UNION
      SELECT hierarchy.ticket_id, account.manager_email
      FROM ticket_hierarchy hierarchy
      JOIN admin_users account ON account.email = hierarchy.owner_email
      WHERE account.manager_email IS NOT NULL
    )
    SELECT 1
    FROM hrops_tickets
    WHERE id = ${id}::uuid
      AND id IN (SELECT ticket_id FROM ticket_hierarchy WHERE owner_email = ${admin.email})
  `;
  return rows.length > 0;
}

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
  const assignedToProvided = Object.hasOwn(body, 'assignedTo');
  if (assignedToProvided && body.assignedTo !== null && typeof body.assignedTo !== 'string') {
    return { error: 'Choose a valid ticket assignee.' };
  }
  const assignedTo = assignedToProvided && typeof body.assignedTo === 'string'
    ? body.assignedTo.trim().toLowerCase() || null
    : assignedToProvided ? null : undefined;
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? new Date(`${dueDate}T00:00:00.000Z`) : null;

  if (!title || title.length > 160) return { error: 'Enter a ticket title (up to 160 characters).' };
  if (description.length > 4000) return { error: 'Ticket details must be 4,000 characters or fewer.' };
  if (!parsedDate || Number(dueDate.slice(0, 4)) < 1 || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dueDate) {
    return { error: 'Choose a valid due date.' };
  }
  if (assignedTo && (!EMAIL.test(assignedTo) || assignedTo.length > 254)) return { error: 'Choose a valid ticket assignee.' };
  if (!PRIORITIES.includes(priority)) return { error: 'Choose a valid ticket priority.' };
  if (includeStatus && !STATUSES.includes(status)) return { error: 'Choose a valid ticket status.' };

  return { data: { title, description, dueDate, priority, status, assignedTo, assignedToProvided } };
}
