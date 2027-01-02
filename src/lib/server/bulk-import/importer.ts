import { getDb } from '$lib/server/db';
import { writeCompletion } from '$lib/server/logging';
import { withMutationBarrier } from '$lib/server/mutation-barrier';
import { mapLegacyDesignations } from '$lib/server/db/designations';
import { readDesignationValues, saveDesignationValues, type DesignationInput } from '$lib/server/designations';

type ImportStatus = 'pending' | 'running' | 'completed' | 'failed';
type RowStatus = 'pending' | 'success' | 'warning' | 'error';

export interface ImportJob {
  id: number;
  filename: string;
  actor: string;
  status: ImportStatus;
  total: number;
  current: number;
  success_count: number;
  warning_count: number;
  error_count: number;
  log_error: string;
  started_at: string | null;
  completed_at: string | null;
  error_message: string;
}

export interface ImportJobRow {
  job_id: number;
  row_number: number;
  payload_json: string;
  status: RowStatus;
  message: string;
}

const activeJobs = new Set<number>();

export function createImportJob(filename: string, actor: string, rows: Record<string, string>[]) {
  const db = getDb();
  const insertJob = db.prepare(`
    INSERT INTO import_jobs(filename, actor, status, total, started_at, format_version)
    VALUES (?, ?, 'pending', ?, CURRENT_TIMESTAMP, 2)
  `);
  const insertRow = db.prepare(`
    INSERT INTO import_job_rows(job_id, row_number, payload_json, status)
    VALUES (?, ?, ?, 'pending')
  `);
  const create = db.transaction(() => {
    const result = insertJob.run(filename, actor, rows.length);
    const jobId = Number(result.lastInsertRowid);
    rows.forEach((row, index) => insertRow.run(jobId, index + 2, JSON.stringify(row)));
    return jobId;
  });
  return create();
}

export function getImportJob(jobId: number): ImportJob | undefined {
  return getDb().prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId) as ImportJob | undefined;
}

export function getLatestImportJob(): ImportJob | undefined {
  return getDb().prepare('SELECT * FROM import_jobs ORDER BY id DESC LIMIT 1').get() as ImportJob | undefined;
}

export function getImportJobRows(jobId: number): ImportJobRow[] {
  return getDb().prepare(`
    SELECT job_id, row_number, payload_json, status, message
    FROM import_job_rows WHERE job_id = ? ORDER BY row_number
  `).all(jobId) as ImportJobRow[];
}

function splitTags(value: string): string[] {
  return [...new Set(value.split('|').map((tag) => tag.trim()).filter(Boolean))];
}

function isSafeHttpUrl(value: string): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function processRow(jobId: number, row: ImportJobRow): 'success' | 'warning' | 'error' {
  const db = getDb();
  try {
    const payload = JSON.parse(row.payload_json) as Record<string, string>;
    const name = payload.name?.trim() ?? '';
    const brandName = payload.brand?.trim() ?? '';
    const type = payload.type?.trim().toLowerCase() ?? '';
    const nailCareTypeName = payload.nail_care_type?.trim() ?? '';
    const inventoryId = payload.inventory_id?.trim() ?? '';
    const productUrl = payload.product_url?.trim() ?? '';
    const collectionName = payload.collection?.trim() ?? '';
    const productLineName = payload.product_line?.trim() ?? '';
    const notes = payload.notes?.trim() ?? '';
    const format = (db.prepare('SELECT format_version FROM import_jobs WHERE id = ?').get(jobId) as { format_version: number }).format_version;
    if (format !== 1 && format !== 2) throw new Error(`Unsupported import format version: ${format}.`);

    if (!name) throw new Error('name is required.');
    if (!brandName) throw new Error('brand is required.');
    if (type !== 'polish' && type !== 'nail_care') throw new Error('type must be polish or nail_care.');
    if (type === 'nail_care' && !nailCareTypeName) throw new Error('nail_care_type is required for nail care products.');
    if (type === 'polish' && nailCareTypeName) throw new Error('nail_care_type must be blank for polish products.');
    if (!isSafeHttpUrl(productUrl)) throw new Error('product_url must be a valid HTTP or HTTPS URL.');

    const brand = db.prepare('SELECT id FROM brands WHERE name = ? COLLATE NOCASE')
      .get(brandName) as { id: number } | undefined;
    if (!brand) throw new Error(`Unknown brand: ${brandName}.`);

    let nailCareTypeId: number | null = null;
    if (type === 'nail_care') {
      const nailCareType = db.prepare('SELECT id FROM nail_care_types WHERE name = ? COLLATE NOCASE')
        .get(nailCareTypeName) as { id: number } | undefined;
      if (!nailCareType) throw new Error(`Unknown nail care type: ${nailCareTypeName}.`);
      nailCareTypeId = nailCareType.id;
    }

    const tagIds: number[] = [];
    for (const category of ['color'] as const) {
      for (const tagName of splitTags(payload[category] ?? '')) {
        const tag = db.prepare('SELECT id FROM tags WHERE category = ? AND name = ? COLLATE NOCASE')
          .get(category, tagName) as { id: number } | undefined;
        if (!tag) throw new Error(`Unknown ${category} tag: ${tagName}.`);
        tagIds.push(tag.id);
      }
    }
    let designations: DesignationInput | undefined;
    if (format === 2) {
      if (type === 'nail_care' && ['inclusion_types', 'opacity', 'effects'].some((key) => payload[key]?.trim())) {
        throw new Error('Polish designation fields must be blank for nail care products.');
      }
      const opacity = splitTags(payload.opacity ?? '');
      if (opacity.length > 1) throw new Error('opacity must contain at most one choice.');
      designations = readDesignationValues(db, opacity[0] ?? '',
        splitTags(payload.inclusion_types ?? ''), splitTags(payload.effects ?? ''));
      if ((payload.magnetic ?? '').trim().toLowerCase() === 'true') {
        const magnetic = db.prepare("SELECT id FROM designation_choices WHERE category = 'effect' AND name = 'magnetic' COLLATE NOCASE")
          .get() as { id: number } | undefined;
        if (magnetic) designations.choiceIds = [...new Set([...designations.choiceIds, magnetic.id])];
      } else if ((payload.magnetic ?? '').trim() && !['false'].includes((payload.magnetic ?? '').trim().toLowerCase())) {
        throw new Error('Magnetic must be true or false.');
      }
    }

    const duplicate = db.prepare(`
      SELECT id FROM polishes
      WHERE brand_id = ? AND name = ? COLLATE NOCASE
    `).get(brand.id, name) as { id: number } | undefined;

    if (duplicate) {
      const duplicateTransaction = db.transaction(() => {
        db.prepare(`
          UPDATE import_job_rows SET status = 'warning', message = ?
          WHERE job_id = ? AND row_number = ?
        `).run(`Skipped duplicate match: ${brandName} ${name}.`, jobId, row.row_number);
        db.prepare(`
          UPDATE import_jobs SET current = current + 1, warning_count = warning_count + 1
          WHERE id = ?
        `).run(jobId);
      });
      duplicateTransaction();
      return 'warning';
    }

    if (inventoryId) {
      const inventoryDuplicate = db.prepare('SELECT id FROM polishes WHERE inventory_id = ?')
        .get(inventoryId);
      if (inventoryDuplicate) throw new Error(`Inventory ID is already in use: ${inventoryId}.`);
    }

    const save = db.transaction(() => {
      let collectionId: number | null = null;
      if (collectionName) {
        const collection = db.prepare('SELECT id FROM collections WHERE name = ? COLLATE NOCASE')
          .get(collectionName) as { id: number } | undefined;
        if (collection) {
          collectionId = collection.id;
        } else {
          const created = db.prepare(
            'INSERT INTO collections(name, description, link, image_filename) VALUES (?, ?, ?, ?)'
          ).run(collectionName, '', '', '');
          collectionId = Number(created.lastInsertRowid);
        }
      }
      let productLineId: number | null = null;
      if (productLineName) {
        const existingLine = db.prepare(
          'SELECT id FROM product_lines WHERE brand_id = ? AND name = ? COLLATE NOCASE'
        ).get(brand.id, productLineName) as { id: number } | undefined;
        if (existingLine) productLineId = existingLine.id;
        else {
          const createdLine = db.prepare(
            'INSERT INTO product_lines(brand_id, name) VALUES (?, ?)'
          ).run(brand.id, productLineName);
          productLineId = Number(createdLine.lastInsertRowid);
        }
      }

      const inserted = db.prepare(`
        INSERT INTO polishes(name, brand_id, product_line_id, type, nail_care_type_id, inventory_id, product_url, notes, collection_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        name,
        brand.id,
        productLineId,
        type,
        nailCareTypeId,
        inventoryId || null,
        productUrl,
        notes,
        collectionId
      );
      const polishId = Number(inserted.lastInsertRowid);
      const attachTag = db.prepare('INSERT OR IGNORE INTO polish_tags(polish_id, tag_id) VALUES (?, ?)');
      for (const tagId of tagIds) attachTag.run(polishId, tagId);
      if (format === 1) {
        const snapshot = db.prepare('INSERT OR IGNORE INTO legacy_designations(polish_id, category, name) VALUES (?, ?, ?)');
        for (const category of ['finish', 'effect'] as const) {
          for (const name of splitTags(payload[category] ?? '')) snapshot.run(polishId, category, name);
        }
        db.prepare('INSERT INTO polish_designation_state(polish_id, legacy_pending) VALUES (?, ?)').run(polishId, Number(type === 'nail_care'));
        if (type === 'polish') mapLegacyDesignations(db, polishId);
      } else if (type === 'polish' && designations) {
        saveDesignationValues(db, polishId, designations);
      }

      db.prepare(`
        UPDATE import_job_rows SET status = 'success', message = ''
        WHERE job_id = ? AND row_number = ?
      `).run(jobId, row.row_number);
      db.prepare(`
        UPDATE import_jobs SET current = current + 1, success_count = success_count + 1
        WHERE id = ?
      `).run(jobId);
    });
    save();
    return 'success';
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'The row could not be processed.';
    const recordError = getDb().transaction(() => {
      getDb().prepare(`
        UPDATE import_job_rows SET status = 'error', message = ?
        WHERE job_id = ? AND row_number = ?
      `).run(reason.slice(0, 1000), jobId, row.row_number);
      getDb().prepare(`
        UPDATE import_jobs SET current = current + 1, error_count = error_count + 1
        WHERE id = ?
      `).run(jobId);
    });
    recordError();
    return 'error';
  }
}

async function processImportJob(jobId: number) {
  if (activeJobs.has(jobId)) return;
  activeJobs.add(jobId);
  const db = getDb();
  db.prepare(`
    UPDATE import_jobs SET status = 'running', started_at = COALESCE(started_at, CURRENT_TIMESTAMP)
    WHERE id = ? AND status != 'completed'
  `).run(jobId);

  try {
    const rows = db.prepare(`
      SELECT job_id, row_number, payload_json, status, message
      FROM import_job_rows
      WHERE job_id = ? AND status = 'pending'
      ORDER BY row_number
    `).all(jobId) as ImportJobRow[];

    for (const row of rows) {
      await withMutationBarrier(async () => {
        processRow(jobId, row);
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }

    const job = getImportJob(jobId);
    if (!job) return;
    const counts = db.prepare(`
      SELECT
        SUM(status = 'success') AS success_count,
        SUM(status = 'warning') AS warning_count,
        SUM(status = 'error') AS error_count
      FROM import_job_rows WHERE job_id = ?
    `).get(jobId) as { success_count: number; warning_count: number; error_count: number };

    db.prepare(`
      UPDATE import_jobs SET
        success_count = ?, warning_count = ?, error_count = ?
      WHERE id = ?
    `).run(counts.success_count ?? 0, counts.warning_count ?? 0, counts.error_count ?? 0, jobId);

    const completed = getImportJob(jobId)!;
    let outcome: 'success' | 'warning' | 'failure';
    let code: string;
    if (completed.error_count > 0) {
      outcome = 'failure';
      code = 'INVENTORY_IMPORT_COMPLETED_WITH_ERRORS';
    } else if (completed.warning_count > 0) {
      outcome = 'warning';
      code = 'INVENTORY_IMPORT_COMPLETED_WITH_WARNINGS';
    } else {
      outcome = 'success';
      code = 'INVENTORY_IMPORT_COMPLETED';
    }
    try {
      await writeCompletion({
        actor: completed.actor,
        action: 'inventory.import',
        code,
        outcome,
        message: `Import ${jobId}: ${completed.success_count} successes, ${completed.warning_count} warnings, ${completed.error_count} errors.`
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Operational logging failed.';
      db.prepare('UPDATE import_jobs SET log_error = ? WHERE id = ?').run(reason, jobId);
    }
    db.prepare(`
      UPDATE import_jobs
      SET status = 'completed', completed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(jobId);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'The import job failed unexpectedly.';
    db.prepare(`
      UPDATE import_jobs
      SET status = 'failed', completed_at = CURRENT_TIMESTAMP, error_message = ?
      WHERE id = ?
    `).run(reason.slice(0, 1000), jobId);
  } finally {
    activeJobs.delete(jobId);
  }
}

export function startImportJob(jobId: number) {
  const schedule = () => {
    if (activeJobs.has(jobId)) {
      setTimeout(schedule, 10);
      return;
    }
    void processImportJob(jobId);
  };
  setTimeout(schedule, 0);
}

export function resumePendingImports() {
  const db = getDb();
  db.prepare(`
    UPDATE import_jobs SET status = 'pending'
    WHERE status IN ('pending', 'running')
  `).run();
  const jobs = db.prepare(`
    SELECT id FROM import_jobs WHERE status = 'pending' ORDER BY id
  `).all() as { id: number }[];
  for (const job of jobs) startImportJob(job.id);
}
