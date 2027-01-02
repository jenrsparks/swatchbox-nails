import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { migrateDesignations } from './designations';

let connection: Database.Database | undefined;

const initialNailCareTypes = ['top coat', 'base coat', 'strengthener', 'ridge filler'];
const initialTags = {
  color: ['black', 'white', 'gray', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'nude', 'clear']
};

const polishTableSql = (table: string) => `
  CREATE TABLE IF NOT EXISTS ${table} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
    product_line_id INTEGER REFERENCES product_lines(id) ON DELETE RESTRICT,
    type TEXT NOT NULL DEFAULT 'polish' CHECK (type IN ('polish', 'nail_care')),
    nail_care_type_id INTEGER REFERENCES nail_care_types(id) ON DELETE RESTRICT,
    inventory_id TEXT UNIQUE,
    product_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((type = 'polish') = (nail_care_type_id IS NULL))
  );
`;

// SQLite cannot change these columns in place, so the polishes table is rebuilt.
function migrateProductTypes(db: Database.Database) {
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      const sequence = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'polishes'").get() as { seq: number } | undefined;
      db.exec(`
        INSERT INTO nail_care_types(id, name) SELECT id, name FROM product_types WHERE name <> 'polish';
        ${polishTableSql('polishes_migrated')}
        INSERT INTO polishes_migrated(id, name, brand_id, product_line_id, type, nail_care_type_id, inventory_id, product_url, notes, collection_id, created_at)
          SELECT p.id, p.name, p.brand_id,
            NULL,
            CASE WHEN t.name = 'polish' THEN 'polish' ELSE 'nail_care' END,
            CASE WHEN t.name = 'polish' THEN NULL ELSE p.type_id END,
            p.inventory_id, p.product_url, p.notes, p.collection_id, p.created_at
          FROM polishes p LEFT JOIN product_types t ON t.id = p.type_id;
        DROP TABLE polishes;
        ALTER TABLE polishes_migrated RENAME TO polishes;
        DROP TABLE product_types;
        CREATE INDEX polishes_name ON polishes(name COLLATE NOCASE);
      `);
      // Keeps IDs of previously deleted polishes from being reused.
      if (sequence) {
        db.prepare("DELETE FROM sqlite_sequence WHERE name = 'polishes'").run();
        db.prepare("INSERT INTO sqlite_sequence(name, seq) VALUES ('polishes', ?)").run(sequence.seq);
      }
      if ((db.pragma('foreign_key_check(polishes)') as unknown[]).length) {
        throw new Error('Product type migration found broken references; no changes were made.');
      }
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

export function getDb(): Database.Database {
  if (connection) return connection;
  const dataDir = process.env.DATA_DIR || join(process.cwd(), 'data');
  mkdirSync(dataDir, { recursive: true });
  connection = new Database(join(dataDir, 'swatchbox.sqlite'));
  connection.pragma('journal_mode = WAL');
  connection.pragma('foreign_keys = ON');
  const existingTables = connection.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
  const tableNames = new Set(existingTables.map((table) => table.name));
  if (tableNames.has('sets') && tableNames.has('collections')) {
    throw new Error('Database contains both legacy sets and collections tables; resolve the duplicate schema before starting.');
  }
  if (tableNames.has('sets')) connection.exec('ALTER TABLE sets RENAME TO collections');
  if (tableNames.has('polishes')) {
    let existingPolishColumns = connection.prepare('PRAGMA table_info(polishes)').all() as { name: string }[];
    if (existingPolishColumns.some((column) => column.name === 'collection_id')
      && !existingPolishColumns.some((column) => column.name === 'inventory_id')) {
      connection.exec('ALTER TABLE polishes RENAME COLUMN collection_id TO inventory_id');
      existingPolishColumns = connection.prepare('PRAGMA table_info(polishes)').all() as { name: string }[];
    }
    if (existingPolishColumns.some((column) => column.name === 'set_id')
      && !existingPolishColumns.some((column) => column.name === 'collection_id')) {
      connection.exec('ALTER TABLE polishes RENAME COLUMN set_id TO collection_id');
    }
  }
  connection.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      last_seen TEXT NOT NULL,
      admin_mode INTEGER NOT NULL DEFAULT 0 CHECK (admin_mode IN (0, 1))
    );
    CREATE INDEX IF NOT EXISTS sessions_last_seen ON sessions(last_seen);
    CREATE TABLE IF NOT EXISTS login_attempts (
      identifier TEXT NOT NULL,
      attempted_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS login_attempts_recent ON login_attempts(identifier, attempted_at);
    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      website TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS product_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(brand_id, name COLLATE NOCASE)
    );
    CREATE TABLE IF NOT EXISTS nail_care_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL CHECK (category IN ('color', 'finish', 'effect')),
      name TEXT NOT NULL COLLATE NOCASE,
      UNIQUE(category, name)
    );
    ${polishTableSql('polishes')}
    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      image_filename TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS collections_name ON collections(name COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS polishes_name ON polishes(name COLLATE NOCASE);
    CREATE TABLE IF NOT EXISTS polish_tags (
      polish_id INTEGER NOT NULL REFERENCES polishes(id) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY(polish_id, tag_id)
    );
    CREATE TABLE IF NOT EXISTS ratings (
      polish_id INTEGER NOT NULL REFERENCES polishes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      value REAL NOT NULL CHECK(value >= 0.5 AND value <= 5 AND value * 2 = CAST(value * 2 AS INTEGER)),
      PRIMARY KEY(polish_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS personal_notes (
      polish_id INTEGER NOT NULL REFERENCES polishes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note TEXT NOT NULL,
      PRIMARY KEY(polish_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      polish_id INTEGER NOT NULL REFERENCES polishes(id) ON DELETE CASCADE,
      filename TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT '',
      is_cover INTEGER NOT NULL DEFAULT 0 CHECK(is_cover IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_cover_per_polish ON photos(polish_id) WHERE is_cover = 1;
    CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      level TEXT NOT NULL CHECK (level IN ('info', 'warn', 'error', 'debug')),
      correlation_id TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      code TEXT NOT NULL,
      outcome TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS import_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      actor TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
      total INTEGER NOT NULL DEFAULT 0,
      current INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      warning_count INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      log_error TEXT NOT NULL DEFAULT '',
      started_at TEXT,
      completed_at TEXT,
      error_message TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS import_job_rows (
      job_id INTEGER NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
      row_number INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'success', 'warning', 'error')),
      message TEXT NOT NULL DEFAULT '',
      PRIMARY KEY(job_id, row_number)
    );
    CREATE INDEX IF NOT EXISTS import_job_rows_status ON import_job_rows(job_id, status);
  `);

  let polishColumns = connection.prepare('PRAGMA table_info(polishes)').all() as { name: string }[];
  if (!polishColumns.some((column) => column.name === 'product_url')) {
    connection.exec("ALTER TABLE polishes ADD COLUMN product_url TEXT NOT NULL DEFAULT ''");
  }
  if (!polishColumns.some((column) => column.name === 'collection_id')) {
    connection.exec('ALTER TABLE polishes ADD COLUMN collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL');
  }
  if (!polishColumns.some((column) => column.name === 'product_line_id')) {
    connection.exec('ALTER TABLE polishes ADD COLUMN product_line_id INTEGER REFERENCES product_lines(id) ON DELETE RESTRICT');
  }
  const collectionColumns = connection.prepare('PRAGMA table_info(collections)').all() as { name: string }[];
  if (!collectionColumns.some((column) => column.name === 'image_filename')) {
    connection.exec("ALTER TABLE collections ADD COLUMN image_filename TEXT NOT NULL DEFAULT ''");
  }
  connection.exec('DROP INDEX IF EXISTS sets_name');

  if (tableNames.has('product_types')) migrateProductTypes(connection);
  try {
    migrateDesignations(connection, tableNames.has('polishes'));
  } catch (error) {
    connection.close();
    connection = undefined;
    throw error;
  }

  // Seeded once, so renamed or deleted types are not recreated.
  const seedNailCareTypes = !tableNames.has('nail_care_types') && !tableNames.has('product_types');
  const insertType = connection.prepare('INSERT OR IGNORE INTO nail_care_types(name) VALUES (?)');
  const insertTag = connection.prepare('INSERT OR IGNORE INTO tags(category, name) VALUES (?, ?)');
  const seed = connection.transaction(() => {
    if (seedNailCareTypes) for (const type of initialNailCareTypes) insertType.run(type);
    for (const [category, names] of Object.entries(initialTags)) {
      for (const name of names) insertTag.run(category, name);
    }
  });
  seed();
  return connection;
}

export function closeDb(): void {
  connection?.close();
  connection = undefined;
}

export { initialTags, initialNailCareTypes };
