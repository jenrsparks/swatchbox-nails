import { readFile, stat } from 'node:fs/promises';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getBackupPath } from '$lib/server/backup';
import { requireAdmin, requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const GET: RequestHandler = async ({ params, cookies }) => {
  const user = requireUser(cookies);
  requireAdmin(user);
  const name = params.name;
  const path = getBackupPath(name);
  if (!path) error(404, 'Backup not found.');

  let contents: Buffer;
  let details;
  try {
    details = await stat(path);
    if (!details.isFile()) error(404, 'Backup not found.');
    contents = await readFile(path);
  } catch (cause) {
    await writeCompletion({
      actor: user.username,
      action: 'backup.download',
      code: 'ERR_BACKUP_UNAVAILABLE',
      outcome: 'failure',
      message: `Backup ${name} is missing from storage.`
    });
    error(404, 'Backup is not available.');
  }

  await writeCompletion({
    actor: user.username,
    action: 'backup.download',
    code: 'BACKUP_DOWNLOAD',
    outcome: 'success',
    message: `Downloaded archive ${name}.`
  });
  return new Response(new Uint8Array(contents), {
    headers: {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Content-Length': String(details.size),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
};
