import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createHash } from 'node:crypto';
import { getDb } from '$lib/server/db';
import { createSession, verifyPassword } from '$lib/server/auth';
import { writeCompletion } from '$lib/server/logging';
import { currentUser } from '$lib/server/request-auth';

export const load: PageServerLoad = async ({ cookies, url }) => {
  const next = url.searchParams.get('next');
  const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : '/';
  if (currentUser(cookies)) redirect(303, safeNext);
  await writeCompletion({
    actor: 'unauthenticated', action: 'auth.login_page', code: 'LOGIN_PAGE_VIEW', outcome: 'success'
  });
  return {
    hasAccounts: (getDb().prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }).count > 0,
    next: safeNext
  };
};

export const actions: Actions = {
  login: async ({ request, cookies, getClientAddress, url }) => {
    const form = await request.formData();
    const username = String(form.get('username') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const address = getClientAddress();
    const identifier = createHash('sha256').update(address).digest('hex');
    const db = getDb();
    const cutoff = Date.now() - 15 * 60 * 1000;
    db.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').run(cutoff);
    const attempts = (db.prepare('SELECT COUNT(*) AS count FROM login_attempts WHERE identifier = ? AND attempted_at >= ?')
      .get(identifier, cutoff) as { count: number }).count;
    const account = db.prepare('SELECT id, username, password_hash, active FROM users WHERE username = ? COLLATE NOCASE')
      .get(username) as { id: number; username: string; password_hash: string; active: number } | undefined;
    if (attempts >= 5 || !account?.active || !verifyPassword(password, account.password_hash)) {
      db.prepare('INSERT INTO login_attempts(identifier, attempted_at) VALUES (?, ?)').run(identifier, Date.now());
      await writeCompletion({
        actor: 'unauthenticated', action: 'auth.login', code: 'ERR_INVALID_CREDENTIALS',
        outcome: 'failure', message: `Failed login for account ${username || '(blank)'}.`
      });
      return fail(attempts >= 5 ? 429 : 400, { message: attempts >= 5 ? 'Too many attempts. Try again in 15 minutes.' : 'Invalid username or password.' });
    }

    db.prepare('DELETE FROM login_attempts WHERE identifier = ?').run(identifier);
    const session = createSession(account.id);
    await writeCompletion({ actor: account.username, action: 'auth.login', code: 'LOGIN_OK', outcome: 'success' });
    cookies.set('swatchbox_session', session.token, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: false, maxAge: 30 * 24 * 60 * 60
    });
    const next = url.searchParams.get('next');
    redirect(303, next?.startsWith('/') && !next.startsWith('//') ? next : '/');
  },
  logout: async ({ cookies }) => {
    const user = currentUser(cookies);
    if (user) {
      const { deleteSession } = await import('$lib/server/auth');
      deleteSession(user.sessionId);
      await writeCompletion({ actor: user.username, action: 'auth.logout', code: 'LOGOUT_OK', outcome: 'success' });
    }
    cookies.delete('swatchbox_session', { path: '/' });
    redirect(303, '/login');
  }
};
