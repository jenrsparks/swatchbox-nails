import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getDb } from '$lib/server/db';
import { requireUser } from '$lib/server/request-auth';

export const GET: RequestHandler = async ({ params, cookies }) => {
  requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id < 1) error(404, 'Collection image not found.');
  const collection = getDb().prepare('SELECT image_filename FROM collections WHERE id = ?')
    .get(id) as { image_filename: string } | undefined;
  if (!collection?.image_filename) error(404, 'Collection image not found.');
  const directory = process.env.DATA_DIR || join(process.cwd(), 'data');
  try {
    const contents = await readFile(join(directory, 'photos', collection.image_filename));
    return new Response(new Uint8Array(contents), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    error(404, 'Collection image is not available.');
  }
};
