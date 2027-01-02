import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeDb, getDb } from '../src/lib/server/db';
import { createBackup, getBackupPath, listBackups } from '../src/lib/server/backup';
import { restoreBackup } from '../src/lib/server/backup/restore';

let dataDir = '';
let backupDir = '';
let photoName = '';
let polishId = 0;

function setup() {
  dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-data-'));
  backupDir = mkdtempSync(join(tmpdir(), 'swatchbox-backups-'));
  process.env.DATA_DIR = dataDir;
  process.env.BACKUP_DIR = backupDir;
  const db = getDb();
  db.prepare('INSERT INTO brands(name) VALUES (?)').run('Example');
  const brandId = Number((db.prepare('SELECT id FROM brands').get() as { id: number }).id);
  polishId = Number(db.prepare('INSERT INTO polishes(name, brand_id) VALUES (?, ?)')
    .run('Restore me', brandId).lastInsertRowid);
  photoName = `${randomUUID()}.webp`;
  mkdirSync(join(dataDir, 'photos'), { recursive: true });
  writeFileSync(join(dataDir, 'photos', photoName), 'processed-image');
  db.prepare('INSERT INTO photos(polish_id, filename, label, is_cover) VALUES (?, ?, ?, 1)')
    .run(polishId, photoName, 'test image');
}

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  if (backupDir) rmSync(backupDir, { recursive: true, force: true });
  dataDir = '';
  backupDir = '';
  delete process.env.DATA_DIR;
  delete process.env.BACKUP_DIR;
});

describe('manual backup and offline restore', () => {
  it('only resolves backup filenames within the configured backup directory', () => {
    setup();
    const name = 'swatchbox-backup-2027-01-01T00-00-00-000Z-test.tar.gz';
    expect(getBackupPath(name)).toBe(join(backupDir, name));
    expect(getBackupPath('../swatchbox.sqlite')).toBeNull();
    expect(getBackupPath('photo.webp')).toBeNull();
  });

  it('creates a verified self-contained database and photo archive and restores it', async () => {
    setup();
    const backup = await createBackup();
    const archive = join(backupDir, backup.name);
    const members = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' });
    expect(members).toContain('swatchbox.sqlite');
    expect(members).toContain(photoName);
    expect(members).not.toContain('logs/');

    getDb().prepare('DELETE FROM polishes WHERE id = ?').run(polishId);
    closeDb();
    writeFileSync(join(dataDir, 'swatchbox.sqlite-wal'), 'stale-wal');
    writeFileSync(join(dataDir, 'swatchbox.sqlite-shm'), 'stale-shm');
    await restoreBackup(archive);
    expect(existsSync(join(dataDir, 'swatchbox.sqlite-wal'))).toBe(false);
    expect(existsSync(join(dataDir, 'swatchbox.sqlite-shm'))).toBe(false);
    expect(existsSync(join(dataDir, 'photos', photoName))).toBe(true);
    expect((getDb().prepare('SELECT name FROM polishes WHERE id = ?').get(polishId) as { name: string }).name).toBe('Restore me');
  });

  it('migrates a restored pre-designation backup on startup', async () => {
    setup();
    const db = getDb();
    db.exec(`
      DROP TABLE polish_designations;
      DROP TABLE polish_designation_state;
      DROP TABLE legacy_designations;
      DROP TABLE designation_choices;
      ALTER TABLE import_jobs DROP COLUMN format_version;
      INSERT INTO tags(category, name) VALUES ('finish', 'jelly');
      INSERT INTO polish_tags(polish_id, tag_id) SELECT ${polishId}, id FROM tags WHERE category = 'finish' AND name = 'jelly';
    `);
    const backup = await createBackup();
    closeDb();
    await restoreBackup(join(backupDir, backup.name));
    const migrated = getDb();
    expect(migrated.prepare(`SELECT c.name, s.needs_review FROM polish_designation_state s
      JOIN designation_choices c ON c.id = s.opacity_id WHERE s.polish_id = ?`).get(polishId))
      .toEqual({ name: 'translucent', needs_review: 1 });
    expect(migrated.prepare('SELECT category, name FROM legacy_designations WHERE polish_id = ?').get(polishId))
      .toEqual({ category: 'finish', name: 'jelly' });
  });

  it('retains only the three newest successful archives', async () => {
    setup();
    for (let index = 0; index < 4; index += 1) {
      await createBackup();
      await new Promise((resolve) => setTimeout(resolve, 3));
    }
    expect(await listBackups()).toHaveLength(3);
  });
});
