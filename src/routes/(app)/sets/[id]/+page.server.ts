import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { getSet } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';

export const load: PageServerLoad = ({ cookies, params }) => {
  requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Set not found');
  const selected = getSet(id);
  if (!selected) error(404, 'Set not found');
  return { selected };
};

export const actions: Actions = {
  deleteSet: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const id = Number((await request.formData()).get('id'));
    const db = getDb();
    const set = db.prepare('SELECT image_filename FROM sets WHERE id = ?')
      .get(id) as { image_filename: string } | undefined;
    if (!set) error(404, 'Set not found');
    const result = db.prepare('DELETE FROM sets WHERE id = ?').run(id);
    if (!result.changes) error(404, 'Set not found');
    if (set.image_filename) {
      const dir = process.env.DATA_DIR || join(process.cwd(), 'data');
      await unlink(join(dir, 'photos', set.image_filename)).catch(() => undefined);
    }
    await writeCompletion({ actor: user.username, action: 'set.delete', code: 'SET_DELETED', outcome: 'success' });
    redirect(303, '/sets');
  }
};
