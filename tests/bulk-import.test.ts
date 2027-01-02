import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '../src/lib/server/db';
import { parseCsv } from '../src/lib/server/bulk-import/csv';
import {
  createImportJob,
  getImportJob,
  getImportJobRows,
  startImportJob,
  resumePendingImports
} from '../src/lib/server/bulk-import/importer';

let dataDir = '';

afterEach(() => {
  closeDb();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  dataDir = '';
  delete process.env.DATA_DIR;
});

function setup() {
  dataDir = mkdtempSync(join(tmpdir(), 'swatchbox-import-test-'));
  process.env.DATA_DIR = dataDir;
  const db = getDb();
  db.prepare('INSERT INTO brands(name) VALUES (?)').run('Example');
  return db;
}

async function waitForJob(jobId: number) {
  for (let i = 0; i < 100; i++) {
    const job = getImportJob(jobId);
    if (job?.status === 'completed' || job?.status === 'failed') return job;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Import job did not finish.');
}

describe('bulk inventory CSV import', () => {
  it('parses quoted fields and validates required headers', () => {
    const parsed = parseCsv(
      'name,brand,type,inventory_id,collection,notes\r\n"Berry, Red","Example",polish,INV-1,"Autumn, 2026","Line one\nLine two"\r\n'
    );
    expect(parsed.rows).toEqual([
      {
        name: 'Berry, Red',
        brand: 'Example',
        type: 'polish',
        inventory_id: 'INV-1',
        collection: 'Autumn, 2026',
        notes: 'Line one\nLine two'
      }
    ]);
    expect(() => parseCsv('name,brand\nBerry,Example')).toThrow('Missing required CSV header: type.');
    expect(() => parseCsv('name,brand,type,effect\nBerry,Example,polish,glitter')).toThrow('Unknown CSV header: effect.');
    expect(() => parseCsv('name,brand,type,magnetic\nBerry,Example,polish,true')).toThrow('Unknown CSV header: magnetic.');
  });

  it('validates new fields and resumes legacy jobs without losing their classifications', async () => {
    const db = setup();
    const rows = parseCsv([
      'name,brand,type,nail_care_type,inclusion_types,opacity,effects',
      'New,Example,polish,,glitter,translucent,magnetic|thermal',
      'Bad,Example,polish,,glitter,opaque|translucent,',
      'Care,Example,nail_care,top coat,,,thermal'
    ].join('\n')).rows;
    const jobId = createImportJob('new.csv', 'Jen', rows);
    startImportJob(jobId);
    const job = await waitForJob(jobId);
    expect(job.success_count).toBe(1);
    expect(job.error_count).toBe(2);
    expect(getImportJobRows(jobId)[1].message).toContain('opacity must contain at most one');
    expect(getImportJobRows(jobId)[2].message).toContain('must be blank');
    expect(db.prepare(`SELECT c.name AS opacity, s.needs_review FROM polish_designation_state s
      JOIN polishes p ON p.id = s.polish_id JOIN designation_choices c ON c.id = s.opacity_id WHERE p.name = 'New'`).get())
      .toEqual({ opacity: 'translucent', needs_review: 0 });
    expect(db.prepare(`SELECT c.name FROM polish_designations pd JOIN polishes p ON p.id = pd.polish_id
      JOIN designation_choices c ON c.id = pd.choice_id WHERE p.name = 'New' AND c.category = 'effect' ORDER BY c.name`).all())
      .toEqual([{ name: 'magnetic' }, { name: 'thermal' }]);

    const queued = createImportJob('queued-format-2.csv', 'Jen', [
      { name: 'Queued', brand: 'Example', type: 'polish', magnetic: 'true', effects: 'thermal' }
    ]);
    startImportJob(queued);
    expect((await waitForJob(queued)).success_count).toBe(1);
    expect(db.prepare(`SELECT c.name FROM polish_designations pd JOIN polishes p ON p.id = pd.polish_id
      JOIN designation_choices c ON c.id = pd.choice_id WHERE p.name = 'Queued' AND c.category = 'effect' ORDER BY c.name`).all())
      .toEqual([{ name: 'magnetic' }, { name: 'thermal' }]);

    const legacy = createImportJob('legacy.csv', 'Jen', [{ name: 'Old', brand: 'Example', type: 'polish', finish: 'jelly', effect: 'magnetic|shimmer' }]);
    db.prepare('UPDATE import_jobs SET format_version = 1 WHERE id = ?').run(legacy);
    startImportJob(legacy);
    expect((await waitForJob(legacy)).success_count).toBe(1);
    expect(db.prepare(`SELECT c.name AS opacity, s.needs_review FROM polish_designation_state s
      JOIN polishes p ON p.id = s.polish_id JOIN designation_choices c ON c.id = s.opacity_id WHERE p.name = 'Old'`).get())
      .toEqual({ opacity: 'translucent', needs_review: 1 });
    expect(db.prepare(`SELECT c.name FROM polish_designations pd JOIN polishes p ON p.id = pd.polish_id
      JOIN designation_choices c ON c.id = pd.choice_id WHERE p.name = 'Old' AND c.category = 'effect'`).get())
      .toEqual({ name: 'magnetic' });
    expect(db.prepare(`SELECT name FROM legacy_designations WHERE polish_id = (SELECT id FROM polishes WHERE name = 'Old') ORDER BY name`).all())
      .toEqual([{ name: 'jelly' }, { name: 'magnetic' }, { name: 'shimmer' }]);
  });

  it('resumes pending legacy rows without relying on optional headers', async () => {
    const db = setup();
    const jobId = createImportJob('legacy.csv', 'Jen', [
      { name: 'Already done', brand: 'Example', type: 'polish' },
      { name: 'Pending', brand: 'Example', type: 'polish' }
    ]);
    db.prepare("UPDATE import_jobs SET format_version = 1, status = 'running', current = 1, success_count = 1 WHERE id = ?").run(jobId);
    db.prepare("UPDATE import_job_rows SET status = 'success' WHERE job_id = ? AND row_number = 2").run(jobId);
    closeDb();
    resumePendingImports();
    const job = await waitForJob(jobId);
    expect(job.success_count).toBe(2);
    expect(getDb().prepare('SELECT name FROM polishes').all()).toEqual([{ name: 'Pending' }]);
    expect(getDb().prepare('SELECT needs_review FROM polish_designation_state').get()).toEqual({ needs_review: 1 });
  });

  it('creates collections and records success, warnings, and errors independently', async () => {
    const db = setup();
    db.prepare('INSERT INTO polishes(name, brand_id) VALUES (?, 1)').run('Existing');
    const parsed = parseCsv([
      'name,brand,type,inventory_id,collection,color,notes',
      'Imported,Example,polish,IMP-1,Autumn,red,Shared note',
      'Existing,Example,polish,,Winter,blue,',
      'Missing,Unknown,polish,,,blue,',
      'Duplicate ID,Example,polish,IMP-1,Winter,,'
    ].join('\n'));
    const jobId = createImportJob('inventory.csv', 'Jen', parsed.rows);
    startImportJob(jobId);

    const job = await waitForJob(jobId);
    expect(job.status).toBe('completed');
    expect(job.success_count).toBe(1);
    expect(job.warning_count).toBe(1);
    expect(job.error_count).toBe(2);
    expect(db.prepare("SELECT name FROM collections ORDER BY name").all()).toEqual([
      { name: 'Autumn' }
    ]);
    expect(db.prepare("SELECT name, inventory_id FROM polishes WHERE name = 'Imported'")
      .get()).toEqual({ name: 'Imported', inventory_id: 'IMP-1' });

    const rows = getImportJobRows(jobId);
    expect(rows.find((row) => row.row_number === 3)?.status).toBe('warning');
    expect(rows.find((row) => row.row_number === 4)?.message).toContain('Unknown brand');
    expect(rows.find((row) => row.row_number === 5)?.message).toContain('Inventory ID');
  });

  it('requires a nail care type for nail care products', async () => {
    setup();
    const parsed = parseCsv('name,brand,type\nCuticle,Example,nail_care');
    const jobId = createImportJob('care.csv', 'Jen', parsed.rows);
    startImportJob(jobId);

    const job = await waitForJob(jobId);
    expect(job.error_count).toBe(1);
    expect(getImportJobRows(jobId)[0].message).toContain('nail_care_type is required');
  });

  it('auto-creates product lines under the row brand', async () => {
    const db = setup();
    const parsed = parseCsv([
      'name,brand,type,product_line',
      'Line Shade,Example,polish,Core Collection'
    ].join('\n'));
    const jobId = createImportJob('lines.csv', 'Jen', parsed.rows);
    startImportJob(jobId);

    const job = await waitForJob(jobId);
    expect(job.status).toBe('completed');
    expect(job.success_count).toBe(1);
    expect(db.prepare("SELECT name FROM product_lines").all()).toEqual([{ name: 'Core Collection' }]);
    expect(db.prepare(`
      SELECT pl.name AS lineName
      FROM polishes p
      JOIN product_lines pl ON pl.id = p.product_line_id
      WHERE p.name = 'Line Shade'
    `).get()).toEqual({ lineName: 'Core Collection' });
  });
});
