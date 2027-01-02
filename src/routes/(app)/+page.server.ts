import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = () => redirect(308, '/polishes');

export const actions: Actions = {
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
