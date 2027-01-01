import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '../src/lib/server/db';
import { getPolishes, getSets } from '../src/lib/server/catalog';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  dataDir = '';
  delete process.env.DATA_DIR;
});

describe('shared polish search and filters', () => {
  it('uses any selected value within a tag group and all selected groups together', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-catalog-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
      .run('Jen', 'unused-test-hash', 'admin');
    db.prepare('INSERT INTO brands(name) VALUES (?), (?)').run('Brand A', 'Brand B');
    const brandA = (db.prepare("SELECT id FROM brands WHERE name = 'Brand A'").get() as { id: number }).id;
    const brandB = (db.prepare("SELECT id FROM brands WHERE name = 'Brand B'").get() as { id: number }).id;
    const polishType = (db.prepare("SELECT id FROM product_types WHERE name = 'polish'").get() as { id: number }).id;
    const tagId = (category: string, name: string) =>
      Number((db.prepare('SELECT id FROM tags WHERE category = ? AND name = ?').get(category, name) as { id: number }).id);
    const red = tagId('color', 'red');
    const blue = tagId('color', 'blue');
    const glitter = tagId('effect', 'glitter');
    const thermal = tagId('effect', 'thermal');

    const addPolish = db.prepare('INSERT INTO polishes(name, brand_id, type_id, inventory_id) VALUES (?, ?, ?, ?)');
    const berry = Number(addPolish.run('Berry', brandA, polishType, 'set-01').lastInsertRowid);
    const blueThermal = Number(addPolish.run('Blue Thermal', brandB, polishType, 'set-02').lastInsertRowid);
    const redThermal = Number(addPolish.run('Red Thermal', brandB, polishType, 'set-03').lastInsertRowid);
    const link = db.prepare('INSERT INTO polish_tags(polish_id, tag_id) VALUES (?, ?)');
    link.run(berry, red); link.run(berry, glitter);
    link.run(blueThermal, blue); link.run(blueThermal, thermal);
    link.run(redThermal, red); link.run(redThermal, thermal);

    expect(getPolishes(1, { colors: ['red', 'blue'], effects: ['glitter'] }).map((row) => row.name)).toEqual(['Berry']);
    expect(getPolishes(1, { search: 'SET-02' }).map((row) => row.name)).toEqual(['Blue Thermal']);
    expect(getPolishes(1).find((row) => row.name === 'Blue Thermal')?.inventoryId).toBe('set-02');
    expect(getPolishes(1, { search: String(blueThermal) }).map((row) => row.name)).toEqual(['Blue Thermal']);
    expect(getPolishes(1, { search: `#${blueThermal}` }).map((row) => row.name)).toEqual(['Blue Thermal']);
  });

  it('searches Sets and exposes their associated polishes', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-sets-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
      .run('Jen', 'unused-test-hash', 'admin');
    db.prepare('INSERT INTO brands(name) VALUES (?)').run('Example');
    const brandId = Number((db.prepare('SELECT id FROM brands').get() as { id: number }).id);
    const typeId = Number((db.prepare("SELECT id FROM product_types WHERE name = 'polish'").get() as { id: number }).id);
    const setId = Number(db.prepare(
      'INSERT INTO sets(name, description, link) VALUES (?, ?, ?)'
    ).run('Coastal', 'Blue and teal shades', 'https://example.com/coastal').lastInsertRowid);
    db.prepare('UPDATE sets SET image_filename = ? WHERE id = ?').run('coastal.webp', setId);
    const polishId = Number(db.prepare(
      'INSERT INTO polishes(name, brand_id, type_id, set_id) VALUES (?, ?, ?, ?)'
    ).run('Ocean', brandId, typeId, setId).lastInsertRowid);

    expect(getSets({ search: 'coastal' }).map((set) => set.name)).toEqual(['Coastal']);
    expect(getSets({ search: 'Ocean' })).toHaveLength(1);
    expect(getSets({ search: 'Blue and teal' })[0].polishes.map((polish) => polish.id)).toContain(polishId);
    expect(getSets()[0].imageUrl).toBe(`/set-images/${setId}`);
  });
});
