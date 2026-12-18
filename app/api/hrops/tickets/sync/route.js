import { bad, getModuleAdmin } from '@/lib/auth';
import { syncGoogleTasksToTickets } from '@/lib/hrops-google-tasks';

export async function POST() {
  const { admin, error } = await getModuleAdmin('hrops');
  if (error) return error;
  const result = await syncGoogleTasksToTickets(admin);
  if (result.error) return Response.json({
    error: result.error,
    code: result.code,
    setupUrl: result.setupUrl,
  }, { status: 400 });
  return Response.json({ ok: true, changed: result.data.changed });
}
