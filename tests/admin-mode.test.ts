import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Cookies } from '@sveltejs/kit';
import { createSession, hashPassword } from '../src/lib/server/auth';
import { closeDb, getDb } from '../src/lib/server/db';
import { POST } from '../src/routes/admin-mode/+server';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  dataDir = '';
  delete process.env.DATA_DIR;
});

describe('admin mode endpoint', () => {
  it('enables and disables admin mode', async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-admin-mode-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare("INSERT INTO users(username, password_hash, role) VALUES ('Admin', ?, 'admin')")
      .run(hashPassword('a-secure-test-password'));
    const session = createSession(1);
    const cookies = { get: () => session.token, set: () => {}, delete: () => {} } as unknown as Cookies;

    const passwordBody = new FormData();
    passwordBody.set('action', 'enable');
    passwordBody.set('password', 'a-secure-test-password');
    const enableResponse = await POST({
      url: new URL('http://localhost/admin-mode'),
      cookies,
      request: new Request('http://localhost/admin-mode', { method: 'POST', body: passwordBody })
    } as never);
    expect(enableResponse).toMatchObject({ status: 200 });
    expect(db.prepare('SELECT admin_mode FROM sessions WHERE id = ?').get(session.id)).toEqual({ admin_mode: 1 });

    const disableBody = new FormData();
    disableBody.set('action', 'disable');
    await expect(POST({
      url: new URL('http://localhost/admin-mode'),
      cookies,
      request: new Request('http://localhost/admin-mode', {
        method: 'POST',
        body: disableBody,
        headers: { referer: 'http://localhost/polishes' }
      })
    } as never)).rejects.toMatchObject({ status: 303 });
    expect(db.prepare('SELECT admin_mode FROM sessions WHERE id = ?').get(session.id)).toEqual({ admin_mode: 0 });
  });

  it('rejects wrong passwords without enabling admin mode', async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-admin-mode-wrong-password-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare("INSERT INTO users(username, password_hash, role) VALUES ('Admin', ?, 'admin')")
      .run(hashPassword('a-secure-test-password'));
    const session = createSession(1);
    const cookies = { get: () => session.token, set: () => {}, delete: () => {} } as unknown as Cookies;
    const body = new FormData();
    body.set('action', 'enable');
    body.set('password', 'wrong-password');

    const response = await POST({
      url: new URL('http://localhost/admin-mode'),
      cookies,
      request: new Request('http://localhost/admin-mode', { method: 'POST', body })
    } as never);
    expect(response).toMatchObject({ status: 400 });
    expect(db.prepare('SELECT admin_mode FROM sessions WHERE id = ?').get(session.id)).toEqual({ admin_mode: 0 });
  });
});
