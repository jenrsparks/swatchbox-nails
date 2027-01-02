import { afterEach, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Cookies } from '@sveltejs/kit';
import { createSession, setAdminMode } from '../src/lib/server/auth';
import { closeDb, getDb } from '../src/lib/server/db';
import { actions } from '../src/routes/(app)/taxonomy/+page.server';
import { load as taxonomyLoad } from '../src/routes/(app)/taxonomy/+page.server';
import { load as adminLayoutLoad } from '../src/routes/(app)/admin/+layout.server';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  delete process.env.DATA_DIR;
});

it('requires admin mode and prevents duplicate, reserved, and in-use choices', async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-designation-admin-'));
  process.env.DATA_DIR = dataDir;
  const db = getDb();
  db.prepare("INSERT INTO users(username, password_hash, role) VALUES ('Admin', 'unused', 'admin')").run();
  const session = createSession(1);
  const cookies = { get: () => session.token, set: () => {}, delete: () => {} } as unknown as Cookies;
  const event = (fields: Record<string, string>) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    return { cookies, request: new Request('http://localhost', { method: 'POST', body }) };
  };
  const add = actions.addDesignation!;
  const remove = actions.deleteDesignation!;
  await expect(add(event({ category: 'effect', name: 'sparkle' }) as never)).rejects.toMatchObject({ status: 403 });
  setAdminMode(session.id, true);
  expect(await add(event({ category: 'effect', name: 'SHIMMER' }) as never)).toMatchObject({ status: 400 });
  expect(await add(event({ category: 'effect', name: 'Magnetic' }) as never)).toMatchObject({ status: 400 });
  db.prepare("INSERT INTO brands(name) VALUES ('Example')").run();
  db.prepare("INSERT INTO polishes(name, brand_id) VALUES ('Example', 1)").run();
  db.prepare(`INSERT INTO polish_designations(polish_id, choice_id)
    SELECT 1, id FROM designation_choices WHERE name = 'shimmer'`).run();
  const shimmer = (db.prepare("SELECT id FROM designation_choices WHERE name = 'shimmer'").get() as { id: number }).id;
  expect(await remove(event({ id: String(shimmer) }) as never)).toMatchObject({ status: 400 });
});

it('returns access denied instead of redirecting users who have admin mode off', async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-admin-access-'));
  process.env.DATA_DIR = dataDir;
  const db = getDb();
  db.prepare("INSERT INTO users(username, password_hash, role) VALUES ('Admin', 'unused', 'admin')").run();
  const session = createSession(1);
  const cookies = { get: () => session.token, set: () => {}, delete: () => {} } as unknown as Cookies;
  const url = new URL('http://localhost/admin/taxonomy');

  expect(() => adminLayoutLoad({ cookies, url } as never)).toThrow();
  try {
    adminLayoutLoad({ cookies, url } as never);
  } catch (cause) {
    expect(cause).toMatchObject({ status: 403 });
  }
  try {
    taxonomyLoad({ cookies, url: new URL('http://localhost/taxonomy') } as never);
  } catch (cause) {
    expect(cause).toMatchObject({ status: 403 });
  }
});
