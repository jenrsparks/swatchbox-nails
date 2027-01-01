import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getDb } from '$lib/server/db';
import { requireUser } from '$lib/server/request-auth';

export const GET: RequestHandler = async ({ params, cookies }) => {
  requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id < 1) error(404, 'Set image not found.');
  const set = getDb().prepare('SELECT image_filename FROM sets WHERE id = ?')
    .get(id) as { image_filename: string } | undefined;
  if (!set?.image_filename) error(404, 'Set image not found.');
  const directory = process.env.DATA_DIR || join(process.cwd(), 'data');
  try {
    const contents = await readFile(join(directory, 'photos', set.image_filename));
    return new Response(new Uint8Array(contents), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    error(404, 'Set image is not available.');
  }
};
