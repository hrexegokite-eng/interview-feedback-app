import { sql } from '@/lib/db';

const TASKS_API = 'https://tasks.googleapis.com/tasks/v1';

function googleDate(value) {
  const date = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00.000Z` : null;
}

function taskNotes(ticket) {
  const description = String(ticket.description || '').trim();
  const priority = String(ticket.priority || 'medium');
  return `HR Ops priority: ${priority}${description ? `\n\n${description}` : ''}`;
}

async function refreshAccessToken(admin) {
  if (admin.googleAccessToken && Number(admin.googleTokenExpiresAt || 0) > Date.now() + 60000) {
    return admin.googleAccessToken;
  }
  if (!admin.googleRefreshToken) return null;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      refresh_token: admin.googleRefreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) return null;
  return data.access_token;
}

async function tasksRequest(admin, url, options = {}) {
  const accessToken = await refreshAccessToken(admin);
  if (!accessToken) return { error: 'Connect Google Tasks from Google sign-in first.' };
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error?.message || 'Google Tasks request failed.';
    const needsApiEnabled = /has not been used|not enabled|SERVICE_DISABLED/i.test(message);
    return {
      error: needsApiEnabled
        ? 'Google Tasks API is not enabled for this Google Cloud project.'
        : message,
      code: needsApiEnabled ? 'GOOGLE_TASKS_API_DISABLED' : 'GOOGLE_TASKS_ERROR',
      setupUrl: needsApiEnabled
        ? 'https://console.cloud.google.com/apis/library/tasks.googleapis.com'
        : null,
    };
  }
  return { data };
}

async function getGoogleTasklist(admin) {
  const result = await tasksRequest(admin, `${TASKS_API}/users/@me/lists?maxResults=100`);
  if (result.error) return result;
  const existing = result.data.items?.find((item) => item.title === 'HROps Tickets');
  if (existing) return { data: existing };
  return tasksRequest(admin, `${TASKS_API}/users/@me/lists`, {
    method: 'POST',
    body: JSON.stringify({ title: 'HROps Tickets' }),
  });
}

export async function syncTicketToGoogle(admin, ticket) {
  const tasklist = await getGoogleTasklist(admin);
  if (tasklist.error) return tasklist;

  const mappings = await sql`
    SELECT google_tasklist_id, google_task_id
    FROM hrops_google_task_sync
    WHERE ticket_id = ${ticket.id}::uuid
  `;
  const mapping = mappings[0];
  const payload = {
    title: ticket.title,
    notes: taskNotes(ticket),
    status: ticket.status === 'completed' ? 'completed' : 'needsAction',
  };
  const due = googleDate(ticket.due_date);
  if (due) payload.due = due;
  if (ticket.status === 'completed') payload.completed = new Date().toISOString();

  const url = mapping
    ? `${TASKS_API}/lists/${encodeURIComponent(mapping.google_tasklist_id)}/tasks/${encodeURIComponent(mapping.google_task_id)}`
    : `${TASKS_API}/lists/${encodeURIComponent(tasklist.data.id)}/tasks`;
  const result = await tasksRequest(admin, url, {
    method: mapping ? 'PATCH' : 'POST',
    body: JSON.stringify(payload),
  });
  if (result.error) {
    await sql`
      INSERT INTO hrops_google_task_sync (ticket_id, google_tasklist_id, google_task_id, synced_at, last_error)
      VALUES (${ticket.id}::uuid, ${tasklist.data.id}, ${mapping?.google_task_id || ''}, now(), ${result.error})
      ON CONFLICT (ticket_id) DO UPDATE
      SET synced_at = now(), last_error = EXCLUDED.last_error
    `;
    return result;
  }

  await sql`
    INSERT INTO hrops_google_task_sync (ticket_id, google_tasklist_id, google_task_id, google_updated_at, synced_at, last_error)
    VALUES (${ticket.id}::uuid, ${tasklist.data.id}, ${result.data.id}, ${result.data.updated ? result.data.updated : null}::timestamptz,
            now(), null)
    ON CONFLICT (ticket_id) DO UPDATE
    SET google_tasklist_id = EXCLUDED.google_tasklist_id,
        google_task_id = EXCLUDED.google_task_id,
        google_updated_at = EXCLUDED.google_updated_at,
        synced_at = EXCLUDED.synced_at,
        last_error = null
  `;
  return { data: result.data };
}

export async function syncGoogleTasksToTickets(admin) {
  const tasklist = await getGoogleTasklist(admin);
  if (tasklist.error) return tasklist;
  const result = await tasksRequest(admin,
    `${TASKS_API}/lists/${encodeURIComponent(tasklist.data.id)}/tasks?showCompleted=true&showHidden=true&maxResults=100`);
  if (result.error) return result;

  let changed = 0;
  for (const task of result.data.items || []) {
    const mappings = await sql`
      SELECT ticket_id
      FROM hrops_google_task_sync
      WHERE google_tasklist_id = ${tasklist.data.id}
        AND google_task_id = ${task.id}
    `;
    if (!mappings[0]) continue;
    const status = task.status === 'completed' ? 'completed' : 'open';
    const dueDate = task.due ? String(task.due).slice(0, 10) : null;
    const updated = await sql`
      UPDATE hrops_tickets
      SET title = ${task.title || 'Untitled task'},
          due_date = CASE WHEN ${dueDate}::text IS NULL THEN due_date ELSE ${dueDate}::date END,
          status = ${status},
          updated_at = now(),
          completed_at = CASE WHEN ${status} = 'completed' THEN COALESCE(completed_at, now()) ELSE NULL END
      WHERE id = ${mappings[0].ticket_id}::uuid
        AND (
          title IS DISTINCT FROM ${task.title || 'Untitled task'}
          OR (${dueDate}::text IS NOT NULL AND due_date IS DISTINCT FROM ${dueDate}::date)
          OR status IS DISTINCT FROM ${status}
        )
      RETURNING id
    `;
    if (updated.length) changed++;
    await sql`
      UPDATE hrops_google_task_sync
      SET google_updated_at = ${task.updated ? task.updated : null}::timestamptz,
          synced_at = now(),
          last_error = null
      WHERE ticket_id = ${mappings[0].ticket_id}::uuid
    `;
  }
  return { data: { changed } };
}
