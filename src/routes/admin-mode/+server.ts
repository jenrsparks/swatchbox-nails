import { json, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '$lib/server/db';
import { setAdminMode, verifyPassword } from '$lib/server/auth';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const POST: RequestHandler = async ({ request, cookies, url }) => {
  const user = requireUser(cookies);
  const form = await request.formData();
  const action = String(form.get('action') ?? '');

  if (action === 'disable') {
    if (user.role !== 'admin') {
      await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ERR_ADMIN_REQUIRED', outcome: 'failure', message: 'Administrator access is required.' });
      return json({ message: 'Administrator access is required.' }, { status: 403 });
    }
    setAdminMode(user.sessionId, false);
    await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ADMIN_MODE_OFF', outcome: 'success' });
    const referer = request.headers.get('referer');
    if (referer) {
      const destination = new URL(referer);
      if (destination.origin === url.origin) throw redirect(303, `${destination.pathname}${destination.search}`);
    }
    throw redirect(303, '/polishes');
  }

  if (action === 'enable') {
    if (user.role !== 'admin') {
      await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ERR_ADMIN_REQUIRED', outcome: 'failure', message: 'Administrator access is required.' });
      return json({ message: 'Administrator access is required.' }, { status: 403 });
    }
    const row = getDb().prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(String(form.get('password') ?? ''), row.password_hash)) {
      await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ERR_ADMIN_PASSWORD', outcome: 'failure', message: 'Administrator mode reauthentication failed.' });
      return json({ message: 'Password check failed. Admin Mode remains off.' }, { status: 400 });
    }
    setAdminMode(user.sessionId, true);
    await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ADMIN_MODE_ON', outcome: 'success' });
    return json({ success: true });
  }

  return json({ message: 'Unknown admin mode action.' }, { status: 400 });
};
