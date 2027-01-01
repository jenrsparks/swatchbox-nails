import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { getCollection } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';

export const load: PageServerLoad = ({ cookies, params }) => {
  requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Collection not found');
  const selected = getCollection(id);
  if (!selected) error(404, 'Collection not found');
  return { selected };
};

export const actions: Actions = {
  deleteCollection: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const id = Number((await request.formData()).get('id'));
    const db = getDb();
    const collection = db.prepare('SELECT image_filename FROM collections WHERE id = ?')
      .get(id) as { image_filename: string } | undefined;
    if (!collection) error(404, 'Collection not found');
    const result = db.prepare('DELETE FROM collections WHERE id = ?').run(id);
    if (!result.changes) error(404, 'Collection not found');
    if (collection.image_filename) {
      const dir = process.env.DATA_DIR || join(process.cwd(), 'data');
      await unlink(join(dir, 'photos', collection.image_filename)).catch(() => undefined);
    }
    await writeCompletion({ actor: user.username, action: 'collection.delete', code: 'COLLECTION_DELETED', outcome: 'success' });
    redirect(303, '/collections');
  }
};
