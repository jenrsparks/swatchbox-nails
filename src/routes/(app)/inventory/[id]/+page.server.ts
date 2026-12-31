import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getInventory } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { getDb } from '$lib/server/db';
import { requireAdmin } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export const load: PageServerLoad = ({ cookies, params }) => {
  const user = requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Polish not found');
  const selected = getInventory(user.id).find((polish) => polish.id === id);
  if (!selected) error(404, 'Polish not found');
  return { selected };
};

export const actions: Actions = {
  deletePolish: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const id = Number((await request.formData()).get('id'));
    const db = getDb();
    const files = db.prepare('SELECT filename FROM photos WHERE polish_id = ?').all(id) as { filename: string }[];
    db.prepare('DELETE FROM polishes WHERE id = ?').run(id);
    await Promise.all(files.map(({ filename }) => unlink(join(photosDir(), filename)).catch(() => undefined)));
    await writeCompletion({ actor: user.username, action: 'polish.delete', code: 'POLISH_DELETED', outcome: 'success' });
    redirect(303, '/inventory');
  },
  deleteFormerRating: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const polishId = Number(form.get('polishId'));
    const userId = Number(form.get('userId'));
    getDb().prepare('DELETE FROM ratings WHERE polish_id = ? AND user_id = ?').run(polishId, userId);
    await writeCompletion({ actor: user.username, action: 'rating.delete_former', code: 'FORMER_RATING_DELETED', outcome: 'success' });
    redirect(303, `/inventory/${polishId}`);
  },
  savePersonalNote: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const polishId = Number(form.get('polishId'));
    const note = String(form.get('note') ?? '').slice(0, 10000);
    if (note.trim()) getDb().prepare(`INSERT INTO personal_notes(polish_id, user_id, note) VALUES (?, ?, ?)
      ON CONFLICT(polish_id, user_id) DO UPDATE SET note = excluded.note`).run(polishId, user.id, note);
    else getDb().prepare('DELETE FROM personal_notes WHERE polish_id = ? AND user_id = ?').run(polishId, user.id);
    await writeCompletion({ actor: user.username, action: 'personal_note.save', code: 'PERSONAL_NOTE_SAVED', outcome: 'success' });
    redirect(303, `/inventory/${polishId}`);
  },
  uploadPhoto: async ({ request, cookies }) => {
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
    redirect(303, `/inventory/${polishId}`);
  },
  setCover: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const id = Number((await request.formData()).get('photoId'));
    const db = getDb();
    const photo = db.prepare('SELECT polish_id FROM photos WHERE id = ?').get(id) as { polish_id: number } | undefined;
    if (!photo) return fail(404, { message: 'Photo was not found.' });
    db.prepare('UPDATE photos SET is_cover = 0 WHERE polish_id = ?').run(photo.polish_id);
    db.prepare('UPDATE photos SET is_cover = 1 WHERE id = ?').run(id);
    await writeCompletion({ actor: user.username, action: 'photo.cover', code: 'PHOTO_COVER_SET', outcome: 'success' });
    redirect(303, `/inventory/${photo.polish_id}`);
  },
  removePhoto: async ({ request, cookies }) => {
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
    redirect(303, `/inventory/${photo.polish_id}`);
  }
};

function photosDir() {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'photos');
}
