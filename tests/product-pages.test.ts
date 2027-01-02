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

function request(fields: Record<string, string | string[]>) {
  const body = new FormData();
  for (const [key, value] of Object.entries({ brandId: '1', name: 'Gloss', ...fields })) {
    if (Array.isArray(value)) {
      for (const item of value) body.append(key, item);
    } else {
      body.set(key, value);
    }
  }
  return new Request('http://localhost', { method: 'POST', body });
}

describe('polish and nail care pages', () => {
  it('saves and removes submitted color tags', async () => {
    const { db, cookies } = setup();
    await expect(newActions.saveProduct({ cookies, request: request({ type: 'polish', color: ['red', 'blue'] }) }))
      .rejects.toMatchObject({ location: '/polishes/1' });

    const tags = () => db.prepare(`
      SELECT tags.name
      FROM polish_tags
      JOIN tags ON tags.id = polish_tags.tag_id
      WHERE polish_tags.polish_id = 1 AND tags.category = 'color'
      ORDER BY tags.name
    `).all().map((row) => (row as { name: string }).name);
    expect(tags()).toEqual(['blue', 'red']);

    await expect(editActions.saveProduct({ cookies, request: request({ id: '1', type: 'polish', color: ['green'] }) }))
      .rejects.toMatchObject({ location: '/polishes/1' });
    expect(tags()).toEqual(['green']);
  });

  it('preserves designations across type changes and explicitly tracks review', async () => {
    const { db, cookies, topCoat } = setup();
    await expect(newActions.saveProduct({ cookies, request: request({ type: 'polish', inclusion: 'shimmer', opacity: 'opaque', effects: 'magnetic' }) }))
      .rejects.toMatchObject({ location: '/polishes/1' });
    const state = () => db.prepare('SELECT opacity_id, needs_review FROM polish_designation_state WHERE polish_id = 1').get() as { opacity_id: number | null; needs_review: number };
    expect(state()).toMatchObject({ needs_review: 0 });
    expect(db.prepare(`SELECT c.name FROM polish_designations pd JOIN designation_choices c ON c.id = pd.choice_id
      WHERE pd.polish_id = 1 AND c.category = 'effect' ORDER BY c.name`).all())
      .toEqual([{ name: 'magnetic' }]);
    const original = state();
    await expect(editActions.saveProduct({ cookies, request: request({ id: '1', type: 'nail_care', nailCareTypeId: String(topCoat) }) }))
      .rejects.toMatchObject({ location: '/nail-care/1' });
    expect(state()).toEqual(original);
    await expect(editActions.saveProduct({ cookies, request: request({ id: '1', type: 'polish', inclusion: 'shimmer', opacity: 'opaque', effects: 'thermal', reviewAction: 'reopen' }) }))
      .rejects.toMatchObject({ location: '/polishes/1' });
    expect(state().needs_review).toBe(1);
    await expect(editActions.saveProduct({ cookies, request: request({ id: '1', type: 'polish', reviewAction: 'reviewed' }) }))
      .rejects.toMatchObject({ location: '/polishes/1' });
    expect(state()).toMatchObject({ opacity_id: null, needs_review: 0 });
  });

  it('maps a legacy nail-care product only on its first conversion', async () => {
    const { db, cookies, topCoat } = setup();
    const id = Number(db.prepare("INSERT INTO polishes(name, brand_id, type, nail_care_type_id) VALUES ('Care', 1, 'nail_care', ?)").run(topCoat).lastInsertRowid);
    db.prepare('INSERT INTO polish_designation_state(polish_id, legacy_pending) VALUES (?, 1)').run(id);
    db.prepare("INSERT INTO legacy_designations(polish_id, category, name) VALUES (?, 'finish', 'jelly'), (?, 'effect', 'magnetic')").run(id, id);
    await expect(editActions.saveProduct({ cookies, request: request({ id: String(id), type: 'polish' }) }))
      .rejects.toMatchObject({ location: `/polishes/${id}` });
    const state = () => db.prepare(`SELECT s.needs_review, s.legacy_pending, c.name AS opacity FROM polish_designation_state s
      LEFT JOIN designation_choices c ON c.id = s.opacity_id WHERE s.polish_id = ?`).get(id);
    expect(state()).toEqual({ needs_review: 1, legacy_pending: 0, opacity: 'translucent' });
    expect(db.prepare(`SELECT c.name FROM polish_designations pd JOIN designation_choices c ON c.id = pd.choice_id
      WHERE pd.polish_id = ? AND c.category = 'effect'`).get(id)).toEqual({ name: 'magnetic' });
    await expect(editActions.saveProduct({ cookies, request: request({ id: String(id), type: 'nail_care', nailCareTypeId: String(topCoat) }) }))
      .rejects.toMatchObject({ location: `/nail-care/${id}` });
    await expect(editActions.saveProduct({ cookies, request: request({ id: String(id), type: 'polish', opacity: 'opaque' }) }))
      .rejects.toMatchObject({ location: `/polishes/${id}` });
    expect(state()).toEqual({ needs_review: 1, legacy_pending: 0, opacity: 'opaque' });
  });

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
