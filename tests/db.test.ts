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
    expect(columns.map((column) => column.name)).toContain('collection_id');
    expect((db.prepare('SELECT inventory_id FROM polishes WHERE name = ?').get('Berry') as { inventory_id: string }).inventory_id)
      .toBe('old-id');
  });

  it('renames Sets and their polish references to Collections without losing associations', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-sets-migration-'));
    const legacyDb = new Database(join(dataDir, 'swatchbox.sqlite'));
    legacyDb.exec(`
      CREATE TABLE sets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        link TEXT NOT NULL DEFAULT '',
        image_filename TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE polishes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        brand_id INTEGER NOT NULL,
        type_id INTEGER NOT NULL,
        collection_id TEXT UNIQUE,
        product_url TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        set_id INTEGER REFERENCES sets(id) ON DELETE SET NULL
      );
      INSERT INTO sets (name, image_filename) VALUES ('Spring', 'spring.webp');
      INSERT INTO polishes (name, brand_id, type_id, collection_id, set_id)
        VALUES ('Berry', 1, 1, 'old-inventory-id', 1);
    `);
    legacyDb.close();
    process.env.DATA_DIR = dataDir;

    const db = getDb();
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    expect(tables.map((table) => table.name)).toContain('collections');
    expect(tables.map((table) => table.name)).not.toContain('sets');
    const migratedPolish = db.prepare('SELECT inventory_id, collection_id FROM polishes WHERE name = ?')
      .get('Berry') as { inventory_id: string; collection_id: number };
    expect(migratedPolish).toEqual({ inventory_id: 'old-inventory-id', collection_id: 1 });
    expect(db.pragma('foreign_key_check')).toEqual([]);
    db.prepare('DELETE FROM collections WHERE id = ?').run(1);
    expect((db.prepare('SELECT collection_id FROM polishes WHERE name = ?').get('Berry') as { collection_id: number | null }).collection_id)
      .toBeNull();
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

  it('supports one Collection per polish and preserves polishes when a Collection is deleted', () => {
    const { db, polishId } = setup();
    const collectionId = Number(db.prepare(
      'INSERT INTO collections(name, description, link) VALUES (?, ?, ?)'
    ).run('Summer 2026', 'Bright collection', 'https://example.com/summer').lastInsertRowid);
    db.prepare('UPDATE polishes SET collection_id = ? WHERE id = ?').run(collectionId, polishId);
    expect((db.prepare('SELECT collection_id FROM polishes WHERE id = ?').get(polishId) as { collection_id: number }).collection_id).toBe(collectionId);

    db.prepare('DELETE FROM collections WHERE id = ?').run(collectionId);
    expect(db.prepare('SELECT id FROM polishes WHERE id = ?').get(polishId)).toBeTruthy();
    expect((db.prepare('SELECT collection_id FROM polishes WHERE id = ?').get(polishId) as { collection_id: number | null }).collection_id).toBeNull();
  });

  it('stores an optional Collection picture filename', () => {
    const { db } = setup();
    const collectionId = Number(db.prepare(
      'INSERT INTO collections(name, image_filename) VALUES (?, ?)'
    ).run('Spring', 'spring.webp').lastInsertRowid);
    expect((db.prepare('SELECT image_filename FROM collections WHERE id = ?').get(collectionId) as { image_filename: string }).image_filename).toBe('spring.webp');
  });

  it('stores an optional polish product URL', () => {
    const { db, polishId } = setup();
    db.prepare('UPDATE polishes SET product_url = ? WHERE id = ?')
      .run('https://example.com/products/berry', polishId);
    expect((db.prepare('SELECT product_url FROM polishes WHERE id = ?').get(polishId) as { product_url: string }).product_url)
      .toBe('https://example.com/products/berry');
  });
});
