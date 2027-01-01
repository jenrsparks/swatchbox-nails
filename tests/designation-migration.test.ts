import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { closeDb, getDb } from '../src/lib/server/db';
import { mapLegacyDesignations } from '../src/lib/server/db/designations';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  delete process.env.DATA_DIR;
});

describe('designation migration', () => {
  it('rolls back a failed migration and allows a later startup to retry', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-designation-retry-'));
    process.env.DATA_DIR = dataDir;
    const db = getDb();
    db.exec(`
      DROP TABLE polish_designations;
      DROP TABLE polish_designation_state;
      DROP TABLE legacy_designations;
      DROP TABLE designation_choices;
      ALTER TABLE import_jobs DROP COLUMN format_version;
      CREATE TABLE legacy_designations (unexpected TEXT);
    `);
    closeDb();
    expect(() => getDb()).toThrow();
    const raw = new Database(join(dataDir, 'swatchbox.sqlite'));
    expect(raw.prepare("SELECT name FROM sqlite_master WHERE name = 'designation_choices'").get()).toBeUndefined();
    raw.exec('DROP TABLE legacy_designations');
    raw.close();
    expect(getDb().prepare("SELECT name FROM designation_choices WHERE name = 'shimmer'").get()).toEqual({ name: 'shimmer' });
  });

  it('snapshots, maps, flags and preserves legacy classifications across restarts', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-designation-'));
    process.env.DATA_DIR = dataDir;
    let db = getDb();
    db.exec(`
      DROP TABLE polish_designations;
      DROP TABLE polish_designation_state;
      DROP TABLE legacy_designations;
      DROP TABLE designation_choices;
      ALTER TABLE import_jobs DROP COLUMN format_version;
      INSERT INTO brands(name) VALUES ('Example');
      INSERT INTO polishes(name, brand_id) VALUES ('One', 1), ('Conflict', 1);
      INSERT INTO polishes(name, brand_id, type, nail_care_type_id)
        VALUES ('Care', 1, 'nail_care', (SELECT id FROM nail_care_types LIMIT 1));
      INSERT INTO tags(category, name) VALUES ('finish', 'jelly'), ('finish', 'crelly');
      INSERT INTO tags(category, name) VALUES ('effect', 'magnetic'), ('effect', 'shimmer'), ('effect', 'glow-in-the-dark');
      INSERT INTO polish_tags SELECT 1, id FROM tags WHERE category = 'effect' AND name IN ('magnetic', 'shimmer', 'glow-in-the-dark');
      INSERT INTO polish_tags SELECT 2, id FROM tags WHERE category = 'finish' AND name IN ('jelly', 'crelly');
      INSERT INTO polish_tags SELECT 3, id FROM tags WHERE category = 'finish' AND name = 'jelly';
    `);
    closeDb();
    db = getDb();
    expect(db.prepare('SELECT magnetic, needs_review, legacy_pending FROM polish_designation_state WHERE polish_id = 1').get())
      .toEqual({ magnetic: 1, needs_review: 1, legacy_pending: 0 });
    expect(db.prepare('SELECT c.name FROM polish_designations p JOIN designation_choices c ON c.id = p.choice_id WHERE p.polish_id = 1 ORDER BY c.name').all())
      .toEqual([{ name: 'glow in the dark' }, { name: 'shimmer' }]);
    expect(db.prepare('SELECT opacity_id FROM polish_designation_state WHERE polish_id = 2').get()).toEqual({ opacity_id: null });
    expect(db.prepare('SELECT legacy_pending FROM polish_designation_state WHERE polish_id = 3').get()).toEqual({ legacy_pending: 1 });
    db.prepare("DELETE FROM tags WHERE name = 'jelly'").run();
    mapLegacyDesignations(db, 3);
    expect(db.prepare('SELECT c.name FROM polish_designation_state s JOIN designation_choices c ON c.id = s.opacity_id WHERE s.polish_id = 3').get())
      .toEqual({ name: 'translucent' });
    db.prepare("UPDATE designation_choices SET name = 'sparkle' WHERE name = 'shimmer'").run();
    closeDb();
    db = getDb();
    expect(db.prepare("SELECT name FROM designation_choices WHERE starter_key = 'inclusion:shimmer'").get()).toEqual({ name: 'sparkle' });
    expect(db.prepare("SELECT name FROM legacy_designations WHERE polish_id = 3").get()).toEqual({ name: 'jelly' });
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});
