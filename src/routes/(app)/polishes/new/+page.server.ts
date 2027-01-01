import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getCollectionOptions, getTaxonomy } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { getDb } from '$lib/server/db';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = ({ cookies }) => {
  requireUser(cookies);
  return { taxonomy: getTaxonomy(), collections: getCollectionOptions() };
};

export const actions: Actions = {
  savePolish: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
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
    const duplicate = db.prepare('SELECT p.id FROM polishes p WHERE p.brand_id = ? AND p.name = ? COLLATE NOCASE').get(brandId, name) as { id: number } | undefined;
    const result = db.prepare('INSERT INTO polishes(name, brand_id, type_id, inventory_id, product_url, notes, collection_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(name, brandId, typeId, String(form.get('inventoryId') ?? '').trim() || null, productUrl, String(form.get('notes') ?? '').trim(), collectionId);
    const polishId = Number(result.lastInsertRowid);
    setTags(polishId, form);
    await writeCompletion({ actor: user.username, action: 'polish.create', code: duplicate ? 'WARN_DUPLICATE_MATCH' : 'POLISH_SAVED', outcome: duplicate ? 'warning' : 'success' });
    redirect(303, `/polishes/${polishId}`);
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

function setTags(polishId: number, form: FormData) {
  const db = getDb();
  db.prepare('DELETE FROM polish_tags WHERE polish_id = ?').run(polishId);
  for (const category of ['color', 'finish', 'effect']) {
    const newTag = String(form.get(`new-${category}`) ?? '').trim();
    const names = [...form.getAll(category).map(String), ...(newTag ? [newTag] : [])];
    for (const name of new Set(names.map((value) => value.trim()).filter(Boolean))) {
      db.prepare('INSERT OR IGNORE INTO tags(category, name) VALUES (?, ?)').run(category, name);
      const tag = db.prepare('SELECT id FROM tags WHERE category = ? AND name = ?').get(category, name) as { id: number };
      db.prepare('INSERT OR IGNORE INTO polish_tags(polish_id, tag_id) VALUES (?, ?)').run(polishId, tag.id);
    }
  }
}
