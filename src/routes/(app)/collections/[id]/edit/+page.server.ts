import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { getPolishOptions, getCollection } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export const load: PageServerLoad = ({ cookies, params }) => {
  requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Collection not found');
  const selected = getCollection(id);
  if (!selected) error(404, 'Collection not found');
  return { selected, polishes: getPolishOptions() };
};

export const actions: Actions = {
  uploadCollectionImage: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const id = Number(form.get('collectionId'));
    if (!Number.isSafeInteger(id) || id < 1) return fail(404, { message: 'Collection not found.' });
    const image = form.get('image');
    if (!(image instanceof File) || !image.size) return fail(400, { message: 'Choose an image to upload.' });
    if (image.size > 25 * 1024 * 1024) return fail(400, { message: 'Images must be 25 MB or smaller.' });
    const db = getDb();
    const existing = db.prepare('SELECT image_filename FROM collections WHERE id = ?')
      .get(id) as { image_filename: string } | undefined;
    if (!existing) return fail(404, { message: 'Collection not found.' });
    const filename = `${randomUUID()}.webp`;
    const dir = photosDir();
    await mkdir(dir, { recursive: true });
    try {
      const buffer = Buffer.from(await image.arrayBuffer());
      const metadata = await sharp(buffer, { limitInputPixels: 100_000_000 })
        .rotate()
        .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      await sharp(metadata).toFile(join(dir, filename));
      db.prepare('UPDATE collections SET image_filename = ? WHERE id = ?').run(filename, id);
      if (existing.image_filename) {
        await unlink(join(dir, existing.image_filename)).catch(() => undefined);
      }
    } catch {
      await unlink(join(dir, filename)).catch(() => undefined);
      return fail(400, { message: 'This image could not be processed. Use a supported image format, or try a JPEG or PNG.' });
    }
    await writeCompletion({ actor: user.username, action: 'collection.image.upload', code: 'COLLECTION_IMAGE_SAVED', outcome: 'success' });
    redirect(303, `/collections/${id}/edit`);
  },
  saveCollection: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const id = Number(form.get('id'));
    const name = String(form.get('name') ?? '').trim();
    const description = String(form.get('description') ?? '').trim();
    const link = String(form.get('link') ?? '').trim();
    if (!name) return fail(400, { message: 'Collection name is required.' });
    if (link) {
      try {
        const url = new URL(link);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('invalid protocol');
      } catch {
        return fail(400, { message: 'Link must be a valid HTTP or HTTPS URL.' });
      }
    }
    const db = getDb();
    const existing = db.prepare('SELECT image_filename FROM collections WHERE id = ?')
      .get(id) as { image_filename: string } | undefined;
    if (!existing) return fail(404, { message: 'Collection not found.' });
    let imageFilename = existing.image_filename;
    const removeImage = form.get('removeImage') === 'true';
    const image = form.get('image');
    if (image instanceof File && image.size) {
      if (image.size > 25 * 1024 * 1024) return fail(400, { message: 'Images must be 25 MB or smaller.' });
      const nextFilename = `${randomUUID()}.webp`;
      const dir = photosDir();
      await mkdir(dir, { recursive: true });
      try {
        const buffer = Buffer.from(await image.arrayBuffer());
        const metadata = await sharp(buffer, { limitInputPixels: 100_000_000 })
          .rotate()
          .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        await sharp(metadata).toFile(join(dir, nextFilename));
        imageFilename = nextFilename;
      } catch {
        await unlink(join(dir, nextFilename)).catch(() => undefined);
        return fail(400, { message: 'This image could not be processed. Use a supported image format, or try a JPEG or PNG.' });
      }
    } else if (removeImage) {
      imageFilename = '';
    }
    const result = db.prepare(
      'UPDATE collections SET name = ?, description = ?, link = ?, image_filename = ? WHERE id = ?'
    ).run(name, description, link, imageFilename, id);
    if (!result.changes) return fail(404, { message: 'Collection not found.' });
    if (existing.image_filename && existing.image_filename !== imageFilename) {
      await unlink(join(photosDir(), existing.image_filename)).catch(() => undefined);
    }
    const selectedPolishIds = new Set(
      form.getAll('polishId').map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0)
    );
    const updatePolishes = db.transaction(() => {
      db.prepare('UPDATE polishes SET collection_id = NULL WHERE collection_id = ?').run(id);
      const updateCollection = db.prepare('UPDATE polishes SET collection_id = ? WHERE id = ?');
      for (const polishId of selectedPolishIds) {
        if (db.prepare('SELECT id FROM polishes WHERE id = ?').get(polishId)) updateCollection.run(id, polishId);
      }
    });
    updatePolishes();
    await writeCompletion({ actor: user.username, action: 'collection.update', code: 'COLLECTION_SAVED', outcome: 'success' });
    redirect(303, `/collections/${id}`);
  }
};

function photosDir() {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'photos');
}
