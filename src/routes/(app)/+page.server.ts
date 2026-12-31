import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { setAdminMode, verifyPassword } from '$lib/server/auth';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = () => redirect(308, '/inventory');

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
    setAdminMode(user.sessionId, false);
    await writeCompletion({ actor: user.username, action: 'auth.admin_mode', code: 'ADMIN_MODE_OFF', outcome: 'success' });
    return { success: true };
  },
  saveRating: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const polishId = Number(form.get('polishId'));
    const value = Number(form.get('value'));
    if (!Number.isFinite(value) || value < 0.5 || value > 5 || value * 2 % 1 !== 0) {
      await writeCompletion({ actor: user.username, action: 'rating.set', code: 'ERR_INVALID_RATING', outcome: 'failure', message: 'Choose a rating from 0.5 to 5 in half-star steps.' });
      return fail(400, { message: 'Choose a rating from 0.5 to 5 in half-star steps.' });
    }
    getDb().prepare(`INSERT INTO ratings(polish_id, user_id, value) VALUES (?, ?, ?)
      ON CONFLICT(polish_id, user_id) DO UPDATE SET value = excluded.value`).run(polishId, user.id, value);
    await writeCompletion({ actor: user.username, action: 'rating.set', code: 'RATING_SAVED', outcome: 'success' });
    return { success: true };
  },
  clearRating: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    getDb().prepare('DELETE FROM ratings WHERE polish_id = ? AND user_id = ?').run(Number(form.get('polishId')), user.id);
    await writeCompletion({ actor: user.username, action: 'rating.clear', code: 'RATING_CLEARED', outcome: 'success' });
    return { success: true };
  }
};
