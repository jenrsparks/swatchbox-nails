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
  startImportJob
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
