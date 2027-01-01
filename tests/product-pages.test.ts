import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Cookies } from '@sveltejs/kit';
import { createSession, hashPassword } from '../src/lib/server/auth';
import { closeDb, getDb } from '../src/lib/server/db';
import { detailLoad, editActions, editLoad, listLoad, newActions } from '../src/lib/server/product-pages';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  delete process.env.DATA_DIR;
});

function setup() {
  dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-pages-'));
  process.env.DATA_DIR = dataDir;
  const db = getDb();
  const userId = Number(db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
    .run('Jen', hashPassword('a-secure-test-password'), 'admin').lastInsertRowid);
  db.prepare("INSERT INTO brands(name) VALUES ('Example')").run();
  const { token } = createSession(userId);
  const cookies = { get: () => token, set: () => {}, delete: () => {} } as unknown as Cookies;
  const topCoat = (db.prepare("SELECT id FROM nail_care_types WHERE name = 'top coat'").get() as { id: number }).id;
  return { db, cookies, topCoat };
}

function request(fields: Record<string, string>) {
  const body = new FormData();
  for (const [key, value] of Object.entries({ brandId: '1', name: 'Gloss', ...fields })) body.set(key, value);
  return new Request('http://localhost', { method: 'POST', body });
}

describe('polish and nail care pages', () => {
  it('validates Type, moves a product between sections and redirects wrong-section URLs', async () => {
    const { db, cookies, topCoat } = setup();
    const row = () => db.prepare('SELECT type, nail_care_type_id AS careType FROM polishes WHERE id = 1').get();

    expect(await newActions.saveProduct({ cookies, request: request({ type: 'nail_care' }) }))
      .toMatchObject({ status: 400, data: { message: 'Choose a nail care type.' } });

    // A nail care type submitted with a polish is ignored.
    await expect(newActions.saveProduct({ cookies, request: request({ type: 'polish', nailCareTypeId: String(topCoat) }) }))
      .rejects.toMatchObject({ location: '/polishes/1' });
    expect(row()).toEqual({ type: 'polish', careType: null });

    await expect(editActions.saveProduct({ cookies, request: request({ id: '1', type: 'nail_care', nailCareTypeId: String(topCoat) }) }))
      .rejects.toMatchObject({ location: '/nail-care/1' });
    expect(row()).toEqual({ type: 'nail_care', careType: topCoat });

    expect(() => detailLoad('polish')({ cookies, params: { id: '1' } }))
      .toThrow(expect.objectContaining({ status: 307, location: '/nail-care/1' }));
    expect(() => editLoad('polish')({ cookies, params: { id: '1' } }))
      .toThrow(expect.objectContaining({ status: 307, location: '/nail-care/1/edit' }));

    const url = new URL('http://localhost/?careType=top+coat');
    const care = await listLoad('nail_care')({ cookies, url });
    expect(care.products.map((product) => product.name)).toEqual(['Gloss']);
    expect(care).toMatchObject({ total: 1, options: { brands: ['Example'] } });
    const polishes = await listLoad('polish')({ cookies, url });
    expect(polishes).toMatchObject({ products: [], total: 0, options: { brands: [] } });
  });
});
