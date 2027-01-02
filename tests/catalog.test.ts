import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '../src/lib/server/db';
import { getPolishes, getCollections, getBrand } from '../src/lib/server/catalog';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  dataDir = '';
  delete process.env.DATA_DIR;
});

describe('shared polish search and filters', () => {
  it('groups brand products by type and exposes selected cover photos', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-brand-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare('INSERT INTO brands(name) VALUES (?)').run('Example');
    const brandId = Number((db.prepare('SELECT id FROM brands').get() as { id: number }).id);
    const polishId = Number(db.prepare(
      "INSERT INTO polishes(name, brand_id, type) VALUES (?, ?, 'polish')"
    ).run('Berry', brandId).lastInsertRowid);
    const careTypeId = Number(db.prepare(
      "INSERT INTO nail_care_types(name) VALUES ('Oil')"
    ).run().lastInsertRowid);
    const careId = Number(db.prepare(
      "INSERT INTO polishes(name, brand_id, type, nail_care_type_id) VALUES (?, ?, 'nail_care', ?)"
    ).run('Cuticle Oil', brandId, careTypeId).lastInsertRowid);
    db.prepare('INSERT INTO photos(polish_id, filename, label, is_cover) VALUES (?, ?, ?, ?)').run(polishId, 'berry-other.webp', 'Other', 0);
    db.prepare('INSERT INTO photos(polish_id, filename, label, is_cover) VALUES (?, ?, ?, ?)').run(polishId, 'berry-cover.webp', 'Cover', 1);
    db.prepare('INSERT INTO photos(polish_id, filename, label, is_cover) VALUES (?, ?, ?, ?)').run(careId, 'care-cover.webp', 'Care Cover', 1);
    const lineId = Number(db.prepare(
      'INSERT INTO product_lines(brand_id, name) VALUES (?, ?)'
    ).run(brandId, 'Berry Line').lastInsertRowid);
    db.prepare('UPDATE polishes SET product_line_id = ? WHERE id = ?').run(lineId, polishId);

    const brand = getBrand(brandId);
    const polishCoverId = (db.prepare(
      'SELECT id FROM photos WHERE polish_id = ? AND is_cover = 1'
    ).get(polishId) as { id: number }).id;
    expect(brand?.polishes.map((product) => product.name)).toEqual(['Berry']);
    expect(brand?.nailCareProducts.map((product) => product.name)).toEqual(['Cuticle Oil']);
    expect(brand?.polishes[0].coverUrl).toBe(`/images/${polishCoverId}`);
    expect(brand?.lines[0].previews).toEqual([{ url: `/images/${polishCoverId}` }]);
  });

  it('supports product line search, filtering, and per-brand uniqueness', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-lines-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)').run('Jen', 'unused', 'admin');
    db.prepare('INSERT INTO brands(name) VALUES (?), (?)').run('Brand A', 'Brand B');
    const brandA = (db.prepare("SELECT id FROM brands WHERE name = 'Brand A'").get() as { id: number }).id;
    const brandB = (db.prepare("SELECT id FROM brands WHERE name = 'Brand B'").get() as { id: number }).id;
    const lineA = Number(db.prepare('INSERT INTO product_lines(brand_id, name) VALUES (?, ?)')
      .run(brandA, 'Glam').lastInsertRowid);
    db.prepare('INSERT INTO product_lines(brand_id, name) VALUES (?, ?)').run(brandB, 'Glam');
    const polishId = Number(db.prepare('INSERT INTO polishes(name, brand_id, product_line_id) VALUES (?, ?, ?)')
      .run('Berry', brandA, lineA).lastInsertRowid);

    expect(getPolishes(1, { search: 'glam' }).map((row) => row.id)).toContain(polishId);
    expect(getPolishes(1, { productLines: ['Glam'] }).map((row) => row.id)).toContain(polishId);
    expect(() => db.prepare('INSERT INTO product_lines(brand_id, name) VALUES (?, ?)').run(brandA, 'GLAM')).toThrow();
  });

  it('uses any selected value within a tag group and all selected groups together', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-catalog-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
      .run('Jen', 'unused-test-hash', 'admin');
    db.prepare('INSERT INTO brands(name) VALUES (?), (?)').run('Brand A', 'Brand B');
    const brandA = (db.prepare("SELECT id FROM brands WHERE name = 'Brand A'").get() as { id: number }).id;
    const brandB = (db.prepare("SELECT id FROM brands WHERE name = 'Brand B'").get() as { id: number }).id;
    const tagId = (category: string, name: string) =>
      Number((db.prepare('SELECT id FROM tags WHERE category = ? AND name = ?').get(category, name) as { id: number }).id);
    const red = tagId('color', 'red');
    const blue = tagId('color', 'blue');
    const choiceId = (name: string) =>
      Number((db.prepare('SELECT id FROM designation_choices WHERE name = ?').get(name) as { id: number }).id);
    const glitter = choiceId('glitter');
    const thermal = choiceId('thermal');

    const addPolish = db.prepare('INSERT INTO polishes(name, brand_id, inventory_id) VALUES (?, ?, ?)');
    const berry = Number(addPolish.run('Berry', brandA, 'set-01').lastInsertRowid);
    const blueThermal = Number(addPolish.run('Blue Thermal', brandB, 'set-02').lastInsertRowid);
    const redThermal = Number(addPolish.run('Red Thermal', brandB, 'set-03').lastInsertRowid);
    const link = db.prepare('INSERT INTO polish_tags(polish_id, tag_id) VALUES (?, ?)');
    link.run(berry, red);
    link.run(blueThermal, blue);
    link.run(redThermal, red);
    const designation = db.prepare('INSERT INTO polish_designations(polish_id, choice_id) VALUES (?, ?)');
    designation.run(berry, glitter);
    designation.run(blueThermal, thermal);
    designation.run(redThermal, thermal);

    expect(getPolishes(1, { colors: ['red', 'blue'], inclusions: ['glitter'] }).map((row) => row.name)).toEqual(['Berry']);
    expect(getPolishes(1, { effects: ['thermal'], noInclusions: true }).map((row) => row.name)).toEqual(['Blue Thermal', 'Red Thermal']);
    expect(getPolishes(1, { inclusions: ['glitter'], noInclusions: true }).map((row) => row.name))
      .toEqual(['Berry', 'Blue Thermal', 'Red Thermal']);
    expect(getPolishes(1, { effects: ['magnetic'] }).map((row) => row.name)).toEqual([]);
    expect(getPolishes(1, { noOpacity: true })).toHaveLength(3);
    expect(getPolishes(1, { search: 'SET-02' }).map((row) => row.name)).toEqual(['Blue Thermal']);
    expect(getPolishes(1).find((row) => row.name === 'Blue Thermal')?.inventoryId).toBe('set-02');
    expect(getPolishes(1, { search: String(blueThermal) }).map((row) => row.name)).toEqual(['Blue Thermal']);
    expect(getPolishes(1, { search: `#${blueThermal}` }).map((row) => row.name)).toEqual(['Blue Thermal']);
  });

  it('searches Collections and exposes their associated polishes', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-collections-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.prepare('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)')
      .run('Jen', 'unused-test-hash', 'admin');
    db.prepare('INSERT INTO brands(name) VALUES (?)').run('Example');
    const brandId = Number((db.prepare('SELECT id FROM brands').get() as { id: number }).id);
    const collectionId = Number(db.prepare(
      'INSERT INTO collections(name, description, link) VALUES (?, ?, ?)'
    ).run('Coastal', 'Blue and teal shades', 'https://example.com/coastal').lastInsertRowid);
    db.prepare('UPDATE collections SET image_filename = ? WHERE id = ?').run('coastal.webp', collectionId);
    const polishId = Number(db.prepare(
      'INSERT INTO polishes(name, brand_id, collection_id) VALUES (?, ?, ?)'
    ).run('Ocean', brandId, collectionId).lastInsertRowid);

    expect(getCollections({ search: 'coastal' }).map((collection) => collection.name)).toEqual(['Coastal']);
    expect(getCollections({ search: 'Ocean' })).toHaveLength(1);
    expect(getCollections({ search: 'Blue and teal' })[0].polishes.map((polish) => polish.id)).toContain(polishId);
    expect(getCollections()[0].imageUrl).toBe(`/collection-images/${collectionId}`);
  });
});
