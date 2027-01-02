import { fail } from '@sveltejs/kit';
import type { Actions, LayoutServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { setAdminMode, verifyPassword } from '$lib/server/auth';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: LayoutServerLoad = ({ cookies }) => {
  return { user: requireUser(cookies) };
};

export const actions: Actions = {
  enableAdmin: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    if (user.role !== 'admin') {
      await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ERR_ADMIN_REQUIRED', outcome: 'failure', message: 'Administrator access is required.' });
      return fail(403, { message: 'Administrator access is required.' });
    }
    const form = await request.formData();
    const row = getDb().prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(String(form.get('password') ?? ''), row.password_hash)) {
      await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ERR_ADMIN_PASSWORD', outcome: 'failure', message: 'Administrator mode reauthentication failed.' });
      return fail(400, { message: 'Password check failed. Admin Mode remains off.' });
    }
    setAdminMode(user.sessionId, true);
    await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ADMIN_MODE_ON', outcome: 'success' });
    return { success: true };
  },
  disableAdmin: async ({ cookies }) => {
    const user = requireUser(cookies);
    if (user.role !== 'admin') {
      await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ERR_ADMIN_REQUIRED', outcome: 'failure', message: 'Administrator access is required.' });
      return fail(403, { message: 'Administrator access is required.' });
    }
    setAdminMode(user.sessionId, false);
    await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ADMIN_MODE_OFF', outcome: 'success' });
    return { success: true };
  }
};
