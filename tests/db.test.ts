import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { closeDb, getDb } from '../src/lib/server/db';
import { hashPassword, verifyPassword, createSession, findSession } from '../src/lib/server/auth';
import { getPolishes, getTaxonomy } from '../src/lib/server/catalog';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  dataDir = '';
  delete process.env.DATA_DIR;
});

function setup() {
  dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-test-'));
  process.env.DATA_DIR = dataDir;
  const db = getDb();
  db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
    .run('Jen', hashPassword('a-secure-test-password'), 'admin');
  db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
    .run('Mike', hashPassword('another-secure-test-password'), 'member');
  db.prepare('INSERT INTO brands(name) VALUES (?)').run('Example');
  const brandId = Number((db.prepare('SELECT id FROM brands WHERE name = ?').get('Example') as { id: number }).id);
  const typeId = Number((db.prepare("SELECT id FROM product_types WHERE name = 'polish'").get() as { id: number }).id);
  const polishId = Number(db.prepare('INSERT INTO polishes(name, brand_id, type_id) VALUES (?, ?, ?)')
    .run('Berry', brandId, typeId).lastInsertRowid);
  return { db, polishId };
}

describe('persistent catalog and identity data', () => {
  it('seeds only the required starter classifications and rejects case-insensitive duplicates', () => {
    const { db } = setup();
    expect(getTaxonomy().types.map((type) => type.name)).toContain('ridge filler');
    expect(getTaxonomy().tags.filter((tag) => tag.category === 'color')).toHaveLength(13);
    expect(() => db.prepare('INSERT INTO brands(name) VALUES (?)').run('EXAMPLE')).toThrow();
  });

  it('keeps sequential polish IDs after deletion and enforces unique inventory IDs', () => {
    const { db, polishId } = setup();
    const typeId = Number((db.prepare("SELECT id FROM product_types WHERE name = 'polish'").get() as { id: number }).id);
    const brandId = Number((db.prepare('SELECT id FROM brands').get() as { id: number }).id);
    db.prepare('UPDATE polishes SET inventory_id = ? WHERE id = ?').run('set-1', polishId);
    expect(() => db.prepare('INSERT INTO polishes(name, brand_id, type_id, inventory_id) VALUES (?, ?, ?, ?)')
      .run('Duplicate', brandId, typeId, 'set-1')).toThrow();
    db.prepare('DELETE FROM polishes WHERE id = ?').run(polishId);
    const next = db.prepare('INSERT INTO polishes(name, brand_id, type_id) VALUES (?, ?, ?)')
      .run('Next', brandId, typeId);
    expect(Number(next.lastInsertRowid)).toBeGreaterThan(polishId);
  });

  it('renames the legacy collection_id column without losing inventory IDs', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-legacy-'));
    const legacyDb = new Database(join(dataDir, 'swatchbox.sqlite'));
    legacyDb.exec(`
      CREATE TABLE polishes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        brand_id INTEGER NOT NULL,
        type_id INTEGER NOT NULL,
        collection_id TEXT UNIQUE,
        product_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO polishes (name, brand_id, type_id, collection_id) VALUES ('Berry', 1, 1, 'old-id');
    `);
    legacyDb.close();
    process.env.DATA_DIR = dataDir;

    const db = getDb();
    const columns = db.prepare('PRAGMA table_info(polishes)').all() as { name: string }[];
    expect(columns.map((column) => column.name)).toContain('inventory_id');
    expect(columns.map((column) => column.name)).not.toContain('collection_id');
    expect((db.prepare('SELECT inventory_id FROM polishes WHERE name = ?').get('Berry') as { inventory_id: string }).inventory_id)
      .toBe('old-id');
  });

  it('limits private-note search to the signed-in user and persists hashed sessions', () => {
    const { db, polishId } = setup();
    const users = db.prepare('SELECT id, username FROM users ORDER BY id').all() as { id: number; username: string }[];
    db.prepare('INSERT INTO personal_notes(polish_id, user_id, note) VALUES (?, ?, ?)')
      .run(polishId, users[0].id, 'secret color note');
    expect(getPolishes(users[0].id, { search: 'secret color' })).toHaveLength(1);
    expect(getPolishes(users[1].id, { search: 'secret color' })).toHaveLength(0);
    const session = createSession(users[0].id);
    expect(findSession(session.token)?.username).toBe('Jen');
    expect((db.prepare('SELECT token_hash FROM sessions').get() as { token_hash: string }).token_hash).not.toBe(session.token);
    expect(verifyPassword('a-secure-test-password', (db.prepare('SELECT password_hash FROM users WHERE id = ?').get(users[0].id) as { password_hash: string }).password_hash)).toBe(true);
  });

  it('supports one Set per polish and preserves polishes when a Set is deleted', () => {
    const { db, polishId } = setup();
    const setId = Number(db.prepare(
      'INSERT INTO sets(name, description, link) VALUES (?, ?, ?)'
    ).run('Summer 2026', 'Bright collection', 'https://example.com/summer').lastInsertRowid);
    db.prepare('UPDATE polishes SET set_id = ? WHERE id = ?').run(setId, polishId);
    expect((db.prepare('SELECT set_id FROM polishes WHERE id = ?').get(polishId) as { set_id: number }).set_id).toBe(setId);

    db.prepare('DELETE FROM sets WHERE id = ?').run(setId);
    expect(db.prepare('SELECT id FROM polishes WHERE id = ?').get(polishId)).toBeTruthy();
    expect((db.prepare('SELECT set_id FROM polishes WHERE id = ?').get(polishId) as { set_id: number | null }).set_id).toBeNull();
  });

  it('stores an optional Set picture filename', () => {
    const { db } = setup();
    const setId = Number(db.prepare(
      'INSERT INTO sets(name, image_filename) VALUES (?, ?)'
    ).run('Spring', 'spring.webp').lastInsertRowid);
    expect((db.prepare('SELECT image_filename FROM sets WHERE id = ?').get(setId) as { image_filename: string }).image_filename).toBe('spring.webp');
  });

  it('stores an optional polish product URL', () => {
    const { db, polishId } = setup();
    db.prepare('UPDATE polishes SET product_url = ? WHERE id = ?')
      .run('https://example.com/products/berry', polishId);
    expect((db.prepare('SELECT product_url FROM polishes WHERE id = ?').get(polishId) as { product_url: string }).product_url)
      .toBe('https://example.com/products/berry');
  });
});
