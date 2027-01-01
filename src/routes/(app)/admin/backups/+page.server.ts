import { fail, redirect, error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createBackup, listBackups } from '$lib/server/backup';
import { requireAdmin, requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = async ({ cookies }) => {
  const user = requireUser(cookies);
  if (user.role !== 'admin') error(403, 'Administrator access is required');
  return { backups: await listBackups() };
};

export const actions: Actions = {
  backupNow: async ({ cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    try {
      const backup = await createBackup();
      await writeCompletion({ actor: user.username, action: 'backup.manual', code: 'BACKUP_OK', outcome: 'success', message: `Created verified archive ${backup.name}.` });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'Backup failed for an unknown reason.';
      await writeCompletion({ actor: user.username, action: 'backup.manual', code: 'ERR_BACKUP_FAILED', outcome: 'failure', message: reason });
      return fail(500, { message: `Backup failed: ${reason}` });
    }
    redirect(303, '/admin/backups');
  }
};
