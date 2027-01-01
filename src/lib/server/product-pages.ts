import { error, fail, redirect, type Cookies } from '@sveltejs/kit';
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { productPath, sections, type ProductType } from '$lib/products';
import { getCollectionOptions, getFilterOptions, getPolishes, getTaxonomy, type CatalogFilter } from './catalog';
import { getDb } from './db';
import { requireAdmin, requireUser } from './request-auth';
import { writeCompletion } from './logging';
import { mapLegacyDesignations } from './db/designations';
import { DesignationValidationError, readDesignationForm, saveDesignationValues } from './designations';

type LoadEvent = { cookies: Cookies; params: Partial<Record<string, string>> };
type ActionEvent = { cookies: Cookies; request: Request };

export function listLoad(type: ProductType) {
  return async ({ cookies, url }: { cookies: Cookies; url: URL }) => {
    const user = requireUser(cookies);
    const filters = {
      search: url.searchParams.get('q') ?? '',
      brands: url.searchParams.getAll('brand'),
      productLines: url.searchParams.getAll('productLine'),
      careTypes: type === 'nail_care' ? url.searchParams.getAll('careType') : [],
      colors: url.searchParams.getAll('color'),
      inclusions: type === 'polish' ? url.searchParams.getAll('inclusion') : [],
      opacities: type === 'polish' ? url.searchParams.getAll('opacity') : [],
      effects: type === 'polish' ? url.searchParams.getAll('effect') : [],
      noInclusions: type === 'polish' && url.searchParams.get('inclusionEmpty') === '1',
      noOpacity: type === 'polish' && url.searchParams.get('opacityEmpty') === '1',
      noEffects: type === 'polish' && url.searchParams.get('effectEmpty') === '1',
      magnetic: type === 'polish' ? url.searchParams.getAll('magnetic') : [],
      review: type === 'polish' ? url.searchParams.getAll('review') : [],
      sort: url.searchParams.get('sort') ?? 'name'
    } satisfies CatalogFilter;
    await writeCompletion({ actor: user.username, action: 'app.view', code: 'VIEW_COMPLETE', outcome: 'success' });
    return {
      type,
      products: getPolishes(user.id, { ...filters, type }),
      total: (getDb().prepare('SELECT COUNT(*) AS count FROM polishes WHERE type = ?').get(type) as { count: number }).count,
      options: getFilterOptions(type),
      filters
    };
  };
}

export function newLoad(type: ProductType) {
  return ({ cookies }: { cookies: Cookies }) => {
    requireUser(cookies);
    return { type, taxonomy: getTaxonomy(), collections: getCollectionOptions() };
  };
}

function findProduct(userId: number, params: LoadEvent['params']) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Product not found');
  const selected = getPolishes(userId).find((product) => product.id === id);
  if (!selected) error(404, 'Product not found');
  return selected;
}

// Temporary redirects, because a product's type can be changed again later.
export function detailLoad(type: ProductType) {
  return ({ cookies, params }: LoadEvent) => {
    const selected = findProduct(requireUser(cookies).id, params);
    if (selected.type !== type) redirect(307, productPath(selected));
    return { selected };
  };
}

export function editLoad(type: ProductType) {
  return ({ cookies, params }: LoadEvent) => {
    const selected = findProduct(requireUser(cookies).id, params);
    if (selected.type !== type) redirect(307, `${productPath(selected)}/edit`);
    return { selected, taxonomy: getTaxonomy(), collections: getCollectionOptions() };
  };
}

function readProduct(form: FormData) {
  const name = String(form.get('name') ?? '').trim();
  const brandId = Number(form.get('brandId'));
  const type = String(form.get('type'));
  if (!name || !brandId) return { message: 'Name and brand are required.' };
  if (type !== 'polish' && type !== 'nail_care') return { message: 'Choose a type.' };
  const db = getDb();
  const nailCareTypeId = type === 'nail_care' ? Number(form.get('nailCareTypeId')) || null : null;
  if (type === 'nail_care' && !db.prepare('SELECT id FROM nail_care_types WHERE id = ?').get(nailCareTypeId)) {
    return { message: 'Choose a nail care type.' };
  }
  const productUrl = String(form.get('productUrl') ?? '').trim();
  if (productUrl && !isSafeHttpUrl(productUrl)) return { message: 'Product URL must be a valid HTTP or HTTPS URL.' };
  const collectionId = Number(form.get('collectionId')) || null;
  if (collectionId !== null && !db.prepare('SELECT id FROM collections WHERE id = ?').get(collectionId)) {
    return { message: 'Selected collection was not found.' };
  }
  let productLineId = Number(form.get('productLineId')) || null;
  const newProductLineName = String(form.get('newProductLineName') ?? '').trim();
  if (newProductLineName) {
    const existing = db.prepare('SELECT id FROM product_lines WHERE brand_id = ? AND name = ? COLLATE NOCASE')
      .get(brandId, newProductLineName) as { id: number } | undefined;
    if (existing) productLineId = existing.id;
    else {
      try {
        const created = db.prepare('INSERT INTO product_lines(brand_id, name) VALUES (?, ?)')
          .run(brandId, newProductLineName);
        productLineId = Number(created.lastInsertRowid);
      } catch (error) {
        if (String(error).includes('UNIQUE')) return { message: 'A product line with that name already exists for this brand.' };
        throw error;
      }
    }
  }
  if (productLineId !== null) {
    const line = db.prepare('SELECT brand_id FROM product_lines WHERE id = ?').get(productLineId) as
      | { brand_id: number }
      | undefined;
    if (!line) return { message: 'Selected product line was not found.' };
    if (line.brand_id !== brandId) return { message: 'Selected product line does not belong to the chosen brand.' };
  }
  return {
    product: {
      name,
      brandId,
      type: type as ProductType,
      nailCareTypeId,
      inventoryId: String(form.get('inventoryId') ?? '').trim() || null,
      productUrl,
      notes: String(form.get('notes') ?? '').trim(),
      collectionId,
      productLineId
    }
  };
}

export const newActions = {
  saveProduct: async ({ request, cookies }: ActionEvent) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const db = getDb();
    let values;
    try { values = readDesignationForm(db, form); }
    catch (error) { if (error instanceof DesignationValidationError) return fail(400, { message: error.message }); throw error; }
    const { product, message } = readProduct(form);
    if (!product) return fail(400, { message });
    const duplicate = db.prepare('SELECT id FROM polishes WHERE brand_id = ? AND name = ? COLLATE NOCASE').get(product.brandId, product.name);
    const id = db.transaction(() => {
      const result = db.prepare(`INSERT INTO polishes(name, brand_id, product_line_id, type, nail_care_type_id, inventory_id, product_url, notes, collection_id)
        VALUES (@name, @brandId, @productLineId, @type, @nailCareTypeId, @inventoryId, @productUrl, @notes, @collectionId)`).run(product);
      const id = Number(result.lastInsertRowid);
      setTags(id, form);
      if (product.type === 'polish') saveDesignationValues(db, id, values);
      return id;
    })();
    await writeCompletion({ actor: user.username, action: 'polish.create', code: duplicate ? 'WARN_DUPLICATE_MATCH' : 'POLISH_SAVED', outcome: duplicate ? 'warning' : 'success' });
    redirect(303, productPath({ id, type: product.type }));
  }
};

export const editActions = {
  saveProduct: async ({ request, cookies }: ActionEvent) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const id = Number(form.get('id'));
    const db = getDb();
    let values;
    try { values = readDesignationForm(db, form); }
    catch (error) { if (error instanceof DesignationValidationError) return fail(400, { message: error.message }); throw error; }
    const { product, message } = readProduct(form);
    if (!product) return fail(400, { message });
    const saved = db.transaction(() => {
      const state = db.prepare('SELECT legacy_pending FROM polish_designation_state WHERE polish_id = ?').get(id) as { legacy_pending: number } | undefined;
      const result = db.prepare(`UPDATE polishes SET name = @name, brand_id = @brandId, product_line_id = @productLineId, type = @type,
        nail_care_type_id = @nailCareTypeId, inventory_id = @inventoryId, product_url = @productUrl, notes = @notes,
        collection_id = @collectionId WHERE id = @id`).run({ ...product, id });
      if (!result.changes) return false;
      setTags(id, form);
      if (product.type === 'polish') {
        if (state?.legacy_pending) mapLegacyDesignations(db, id);
        else saveDesignationValues(db, id, values);
        if (form.get('reviewAction') === 'reviewed' && !state?.legacy_pending) db.prepare('UPDATE polish_designation_state SET needs_review = 0 WHERE polish_id = ?').run(id);
        if (form.get('reviewAction') === 'reopen') db.prepare('UPDATE polish_designation_state SET needs_review = 1 WHERE polish_id = ?').run(id);
      }
      return true;
    })();
    if (!saved) return fail(404, { message: 'Product not found.' });
    await writeCompletion({ actor: user.username, action: 'polish.update', code: 'POLISH_SAVED', outcome: 'success' });
    redirect(303, productPath({ id, type: product.type }));
  }
};

export function detailActions(type: ProductType) {
  const { path } = sections[type];
  return {
    deletePolish: async ({ request, cookies }: ActionEvent) => {
      const user = requireUser(cookies);
      const id = Number((await request.formData()).get('id'));
      const db = getDb();
      const files = db.prepare('SELECT filename FROM photos WHERE polish_id = ?').all(id) as { filename: string }[];
      db.prepare('DELETE FROM polishes WHERE id = ?').run(id);
      await Promise.all(files.map(({ filename }) => unlink(join(photosDir(), filename)).catch(() => undefined)));
      await writeCompletion({ actor: user.username, action: 'polish.delete', code: 'POLISH_DELETED', outcome: 'success' });
      redirect(303, path);
    },
    deleteFormerRating: async ({ request, cookies }: ActionEvent) => {
      const user = requireUser(cookies);
      requireAdmin(user);
      const form = await request.formData();
      const polishId = Number(form.get('polishId'));
      const userId = Number(form.get('userId'));
      getDb().prepare('DELETE FROM ratings WHERE polish_id = ? AND user_id = ?').run(polishId, userId);
      await writeCompletion({ actor: user.username, action: 'rating.delete_former', code: 'FORMER_RATING_DELETED', outcome: 'success' });
      redirect(303, `${path}/${polishId}`);
    },
    savePersonalNote: async ({ request, cookies }: ActionEvent) => {
      const user = requireUser(cookies);
      const form = await request.formData();
      const polishId = Number(form.get('polishId'));
      const note = String(form.get('note') ?? '').slice(0, 10000);
      if (note.trim()) getDb().prepare(`INSERT INTO personal_notes(polish_id, user_id, note) VALUES (?, ?, ?)
        ON CONFLICT(polish_id, user_id) DO UPDATE SET note = excluded.note`).run(polishId, user.id, note);
      else getDb().prepare('DELETE FROM personal_notes WHERE polish_id = ? AND user_id = ?').run(polishId, user.id);
      await writeCompletion({ actor: user.username, action: 'personal_note.save', code: 'PERSONAL_NOTE_SAVED', outcome: 'success' });
      redirect(303, `${path}/${polishId}`);
    },
    uploadPhoto: async ({ request, cookies }: ActionEvent) => {
      const user = requireUser(cookies);
      const form = await request.formData();
      const polishId = Number(form.get('polishId'));
      const image = form.get('image');
      if (!(image instanceof File) || !image.size) return fail(400, { message: 'Choose an image to upload.' });
      if (image.size > 25 * 1024 * 1024) return fail(400, { message: 'Images must be 25 MB or smaller.' });
      const filename = `${randomUUID()}.webp`;
      const dir = photosDir();
      await mkdir(dir, { recursive: true });
      try {
        const buffer = Buffer.from(await image.arrayBuffer());
        const metadata = await sharp(buffer, { limitInputPixels: 100_000_000 }).rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
        await sharp(metadata).toFile(join(dir, filename));
        const db = getDb();
        const cover = (db.prepare('SELECT COUNT(*) AS count FROM photos WHERE polish_id = ?').get(polishId) as { count: number }).count === 0;
        db.prepare('INSERT INTO photos(polish_id, filename, label, is_cover) VALUES (?, ?, ?, ?)').run(polishId, filename, image.name.slice(0, 200), cover ? 1 : 0);
      } catch {
        await unlink(join(dir, filename)).catch(() => undefined);
        return fail(400, { message: 'This image could not be processed. Use a supported image format, or try a JPEG or PNG.' });
      }
      await writeCompletion({ actor: user.username, action: 'photo.upload', code: 'PHOTO_SAVED', outcome: 'success' });
      redirect(303, `${path}/${polishId}`);
    },
    setCover: async ({ request, cookies }: ActionEvent) => {
      const user = requireUser(cookies);
      const id = Number((await request.formData()).get('photoId'));
      const db = getDb();
      const photo = db.prepare('SELECT polish_id FROM photos WHERE id = ?').get(id) as { polish_id: number } | undefined;
      if (!photo) return fail(404, { message: 'Photo was not found.' });
      db.prepare('UPDATE photos SET is_cover = 0 WHERE polish_id = ?').run(photo.polish_id);
      db.prepare('UPDATE photos SET is_cover = 1 WHERE id = ?').run(id);
      await writeCompletion({ actor: user.username, action: 'photo.cover', code: 'PHOTO_COVER_SET', outcome: 'success' });
      redirect(303, `${path}/${photo.polish_id}`);
    },
    removePhoto: async ({ request, cookies }: ActionEvent) => {
      const user = requireUser(cookies);
      const id = Number((await request.formData()).get('photoId'));
      const db = getDb();
      const photo = db.prepare('SELECT polish_id, filename, is_cover FROM photos WHERE id = ?').get(id) as { polish_id: number; filename: string; is_cover: number } | undefined;
      if (!photo) return fail(404, { message: 'Photo was not found.' });
      db.prepare('DELETE FROM photos WHERE id = ?').run(id);
      if (photo.is_cover) {
        const next = db.prepare('SELECT id FROM photos WHERE polish_id = ? ORDER BY id LIMIT 1').get(photo.polish_id) as { id: number } | undefined;
        if (next) db.prepare('UPDATE photos SET is_cover = 1 WHERE id = ?').run(next.id);
      }
      await unlink(join(photosDir(), photo.filename)).catch(() => undefined);
      await writeCompletion({ actor: user.username, action: 'photo.delete', code: 'PHOTO_DELETED', outcome: 'success' });
      redirect(303, `${path}/${photo.polish_id}`);
    }
  };
}

function photosDir() {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'photos');
}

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
  db.prepare("DELETE FROM polish_tags WHERE polish_id = ? AND tag_id IN (SELECT id FROM tags WHERE category = 'color')").run(polishId);
  for (const category of ['color']) {
    const newTag = String(form.get(`new-${category}`) ?? '').trim();
    const names = [...form.getAll(category).map(String), ...(newTag ? [newTag] : [])];
    for (const name of new Set(names.map((value) => value.trim()).filter(Boolean))) {
      db.prepare('INSERT OR IGNORE INTO tags(category, name) VALUES (?, ?)').run(category, name);
      const tag = db.prepare('SELECT id FROM tags WHERE category = ? AND name = ?').get(category, name) as { id: number };
      db.prepare('INSERT OR IGNORE INTO polish_tags(polish_id, tag_id) VALUES (?, ?)').run(polishId, tag.id);
    }
  }
}
