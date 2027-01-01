import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getPolishes, getCollectionOptions, getTaxonomy } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { getDb } from '$lib/server/db';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = ({ cookies, params }) => {
  const user = requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Polish not found');
  const selected = getPolishes(user.id).find((polish) => polish.id === id);
  if (!selected) error(404, 'Polish not found');
  return { selected, taxonomy: getTaxonomy(), collections: getCollectionOptions() };
};

export const actions: Actions = {
  savePolish: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const id = Number(form.get('id'));
    const name = String(form.get('name') ?? '').trim();
    const brandId = Number(form.get('brandId'));
    const typeId = Number(form.get('typeId'));
    if (!name || !brandId || !typeId) return fail(400, { message: 'Name, brand, and product type are required.' });
    const productUrl = String(form.get('productUrl') ?? '').trim();
    if (productUrl && !isSafeHttpUrl(productUrl)) return fail(400, { message: 'Product URL must be a valid HTTP or HTTPS URL.' });
    const db = getDb();
    const collectionId = Number(form.get('collectionId')) || null;
    if (collectionId !== null && !db.prepare('SELECT id FROM collections WHERE id = ?').get(collectionId)) {
      return fail(400, { message: 'Selected collection was not found.' });
    }
    const result = db.prepare('UPDATE polishes SET name = ?, brand_id = ?, type_id = ?, inventory_id = ?, product_url = ?, notes = ?, collection_id = ? WHERE id = ?')
      .run(name, brandId, typeId, String(form.get('inventoryId') ?? '').trim() || null, productUrl, String(form.get('notes') ?? '').trim(), collectionId, id);
    if (!result.changes) return fail(404, { message: 'Polish not found.' });
    db.prepare('DELETE FROM polish_tags WHERE polish_id = ?').run(id);
    for (const category of ['color', 'finish', 'effect']) {
      for (const name of new Set(form.getAll(category).map(String).map((value) => value.trim()).filter(Boolean))) {
        db.prepare('INSERT OR IGNORE INTO tags(category, name) VALUES (?, ?)').run(category, name);
        const tag = db.prepare('SELECT id FROM tags WHERE category = ? AND name = ?').get(category, name) as { id: number };
        db.prepare('INSERT OR IGNORE INTO polish_tags(polish_id, tag_id) VALUES (?, ?)').run(id, tag.id);
      }
    }
    await writeCompletion({ actor: user.username, action: 'polish.update', code: 'POLISH_SAVED', outcome: 'success' });
    redirect(303, `/polishes/${id}`);
  }
};

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
