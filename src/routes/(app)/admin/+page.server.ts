import { fail, redirect, error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { listBackups } from '$lib/server/backup';
import { requireUser } from '$lib/server/request-auth';
import { requireAdmin } from '$lib/server/request-auth';
import { hashPassword } from '$lib/server/auth';
import { writeCompletion } from '$lib/server/logging';
import { createBackup } from '$lib/server/backup';

export const load: PageServerLoad = async ({ cookies }) => {
  const user = requireUser(cookies);
  if (user.role !== 'admin') error(403, 'Administrator access is required');
  const accounts = (getDb().prepare('SELECT id, username, role, active FROM users ORDER BY id')
    .all() as { id: number; username: string; role: string; active: number }[])
    .map((account) => ({ ...account, active: Boolean(account.active) }));
  return { accounts, backups: await listBackups() };
};

export const actions: Actions = {
  createAccount: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const username = String(form.get('username') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const role = String(form.get('role') ?? '') === 'admin' ? 'admin' : 'member';
    if (!username || password.length < 12) return fail(400, { message: 'Enter a username and a password of at least 12 characters.' });
    try { getDb().prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)').run(username, hashPassword(password), role); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That username is already in use.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'account.create', code: 'ACCOUNT_CREATED', outcome: 'success' });
    redirect(303, '/admin');
  },
  resetPassword: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const password = String(form.get('password') ?? '');
    if (password.length < 12) return fail(400, { message: 'Use a password of at least 12 characters.' });
    getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), Number(form.get('userId')));
    getDb().prepare('DELETE FROM sessions WHERE user_id = ?').run(Number(form.get('userId')));
    await writeCompletion({ actor: user.username, action: 'account.password_reset', code: 'PASSWORD_RESET', outcome: 'success' });
    redirect(303, '/admin');
  },
  deactivateAccount: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const targetId = Number(form.get('targetId') ?? form.get('userId'));
    const db = getDb();
    const target = db.prepare('SELECT id, role, active FROM users WHERE id = ?').get(targetId) as { id: number; role: string; active: number } | undefined;
    if (!target || !target.active) return fail(400, { message: 'Account is already inactive.' });
    const activeAdmins = (db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1").get() as { count: number }).count;
    if (target.role === 'admin' && activeAdmins <= 1) return fail(400, { message: 'The last active administrator cannot be deactivated.' });
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(targetId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    await writeCompletion({ actor: user.username, action: 'account.deactivate', code: 'ACCOUNT_DEACTIVATED', outcome: 'success' });
    redirect(303, '/admin');
  },
  backupNow: async ({ cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    try {
      const backup = await createBackup();
      await writeCompletion({ actor: user.username, action: 'backup.manual', code: 'BACKUP_OK', outcome: 'success', message: `Created verified archive ${backup.name}.` });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Backup failed for an unknown reason.';
      await writeCompletion({ actor: user.username, action: 'backup.manual', code: 'ERR_BACKUP_FAILED', outcome: 'failure', message: reason });
      return fail(500, { message: `Backup failed: ${reason}` });
    }
    redirect(303, '/admin');
  }
};
