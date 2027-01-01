import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { getPolishOptions } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export const load: PageServerLoad = ({ cookies }) => {
  requireUser(cookies);
  return { polishes: getPolishOptions() };
};

export const actions: Actions = {
  saveCollection: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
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
    let imageFilename = '';
    const image = form.get('image');
    if (image instanceof File && image.size) {
      if (image.size > 25 * 1024 * 1024) return fail(400, { message: 'Images must be 25 MB or smaller.' });
      imageFilename = `${randomUUID()}.webp`;
      const dir = photosDir();
      await mkdir(dir, { recursive: true });
      try {
        const buffer = Buffer.from(await image.arrayBuffer());
        const metadata = await sharp(buffer, { limitInputPixels: 100_000_000 })
          .rotate()
          .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        await sharp(metadata).toFile(join(dir, imageFilename));
      } catch {
        await unlink(join(dir, imageFilename)).catch(() => undefined);
        return fail(400, { message: 'This image could not be processed. Use a supported image format, or try a JPEG or PNG.' });
      }
    }
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO collections(name, description, link, image_filename) VALUES (?, ?, ?, ?)'
    ).run(name, description, link, imageFilename);
    const id = Number(result.lastInsertRowid);
    const savePolishes = db.transaction(() => {
      for (const polishId of new Set(form.getAll('polishId').map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0))) {
        const exists = db.prepare('SELECT id FROM polishes WHERE id = ?').get(polishId);
        if (exists) db.prepare('UPDATE polishes SET collection_id = ? WHERE id = ?').run(id, polishId);
      }
    });
    savePolishes();
    await writeCompletion({ actor: user.username, action: 'collection.create', code: 'COLLECTION_SAVED', outcome: 'success' });
    redirect(303, `/collections/${id}`);
  }
};

function photosDir() {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'photos');
}
