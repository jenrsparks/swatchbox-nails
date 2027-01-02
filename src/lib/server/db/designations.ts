import type Database from 'better-sqlite3';

export const initialDesignations = {
  inclusion: ['flaky', 'glitter', 'shimmer'],
  opacity: ['opaque', 'semi-opaque', 'translucent', 'transparent'],
  effect: ['thermal', 'solar', 'glow in the dark', 'magnetic', 'holographic', 'pearlescent', 'iridescent']
} as const;

export type DesignationCategory = keyof typeof initialDesignations;

export function mapLegacyDesignations(db: Database.Database, polishId: number) {
  const rows = db.prepare('SELECT name FROM legacy_designations WHERE polish_id = ?').all(polishId) as { name: string }[];
  const choice = db.prepare('SELECT id FROM designation_choices WHERE starter_key = ?');
  const attach = db.prepare('INSERT OR IGNORE INTO polish_designations(polish_id, choice_id) VALUES (?, ?)');
  const opacity = new Set<number>();
  for (const row of rows) {
    const name = row.name.trim().toLocaleLowerCase();
    const normalized = name.replace(/[\s-]+/g, ' ');
    let key = name;
    if (name === 'jelly') key = 'translucent';
    if (name === 'crelly') key = 'semi-opaque';
    if (name === 'crème' || name === 'creme') key = 'opaque';
    if (normalized === 'glow in the dark') key = 'glow in the dark';
    const category = (Object.keys(initialDesignations) as DesignationCategory[])
      .find((kind) => (initialDesignations[kind] as readonly string[]).includes(key));
    if (!category) continue;
    const found = choice.get(`${category}:${key}`) as { id: number } | undefined;
    if (!found) continue;
    if (category === 'opacity') opacity.add(found.id);
    else attach.run(polishId, found.id);
  }
  db.prepare(`
    UPDATE polish_designation_state SET opacity_id = ?, needs_review = 1, legacy_pending = 0
    WHERE polish_id = ?
  `).run(opacity.size === 1 ? [...opacity][0] : null, polishId);
}

export function migrateDesignations(db: Database.Database, existingProducts: boolean) {
  const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'designation_choices'").get();
  if (!exists) {
    db.transaction(() => {
      db.exec(`
      CREATE TABLE designation_choices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL CHECK(category IN ('inclusion', 'opacity', 'effect')),
        name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(name)) > 0),
        starter_key TEXT UNIQUE
      );
      CREATE TABLE polish_designation_state (
        polish_id INTEGER PRIMARY KEY REFERENCES polishes(id) ON DELETE CASCADE,
        opacity_id INTEGER REFERENCES designation_choices(id) ON DELETE RESTRICT,
        needs_review INTEGER NOT NULL DEFAULT 0 CHECK(needs_review IN (0, 1)),
        legacy_pending INTEGER NOT NULL DEFAULT 0 CHECK(legacy_pending IN (0, 1))
      );
      CREATE TABLE polish_designations (
        polish_id INTEGER NOT NULL REFERENCES polishes(id) ON DELETE CASCADE,
        choice_id INTEGER NOT NULL REFERENCES designation_choices(id) ON DELETE RESTRICT,
        PRIMARY KEY(polish_id, choice_id)
      );
      CREATE TABLE legacy_designations (
        polish_id INTEGER NOT NULL REFERENCES polishes(id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK(category IN ('finish', 'effect')),
        name TEXT NOT NULL,
        PRIMARY KEY(polish_id, category, name)
      );
      ALTER TABLE import_jobs ADD COLUMN format_version INTEGER NOT NULL DEFAULT 1;
      `);
      const insert = db.prepare('INSERT INTO designation_choices(category, name, starter_key) VALUES (?, ?, ?)');
      for (const [category, names] of Object.entries(initialDesignations)) {
        for (const name of names) insert.run(category, name, `${category}:${name}`);
      }
      if (existingProducts) {
        db.exec(`
        INSERT INTO legacy_designations(polish_id, category, name)
        SELECT pt.polish_id, t.category, t.name FROM polish_tags pt
        JOIN tags t ON t.id = pt.tag_id WHERE t.category IN ('finish', 'effect');
        INSERT INTO polish_designation_state(polish_id, legacy_pending)
        SELECT id, CASE WHEN type = 'nail_care' THEN 1 ELSE 0 END FROM polishes;
        `);
        const polishes = db.prepare("SELECT id FROM polishes WHERE type = 'polish'").all() as { id: number }[];
        for (const polish of polishes) mapLegacyDesignations(db, polish.id);
      }
    })();
  } else {
    const choiceTable = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'designation_choices'")
      .get() as { sql: string } | undefined;
    if (choiceTable?.sql?.toLocaleLowerCase().includes("lower(name)") &&
      choiceTable.sql.toLocaleLowerCase().includes("'magnetic'")) {
      db.pragma('foreign_keys = OFF');
      try {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE designation_choices_migrated (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              category TEXT NOT NULL CHECK(category IN ('inclusion', 'opacity', 'effect')),
              name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(name)) > 0),
              starter_key TEXT UNIQUE
            );
            INSERT INTO designation_choices_migrated(id, category, name, starter_key)
            SELECT id, category, name, starter_key FROM designation_choices;
            DROP TABLE designation_choices;
            ALTER TABLE designation_choices_migrated RENAME TO designation_choices;
          `);
        })();
      } finally {
        db.pragma('foreign_keys = ON');
      }
    }
    const insert = db.prepare('INSERT OR IGNORE INTO designation_choices(category, name, starter_key) VALUES (?, ?, ?)');
    for (const [category, names] of Object.entries(initialDesignations)) {
      for (const name of names) insert.run(category, name, `${category}:${name}`);
    }
  }

  const stateColumns = db.prepare('PRAGMA table_info(polish_designation_state)').all() as { name: string }[];
  if (stateColumns.some((column) => column.name === 'magnetic')) {
    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        db.exec(`
          CREATE TABLE polish_designation_state_migrated (
            polish_id INTEGER PRIMARY KEY REFERENCES polishes(id) ON DELETE CASCADE,
            opacity_id INTEGER REFERENCES designation_choices(id) ON DELETE RESTRICT,
            needs_review INTEGER NOT NULL DEFAULT 0 CHECK(needs_review IN (0, 1)),
            legacy_pending INTEGER NOT NULL DEFAULT 0 CHECK(legacy_pending IN (0, 1))
          );
          INSERT INTO polish_designation_state_migrated(polish_id, opacity_id, needs_review, legacy_pending)
          SELECT polish_id, opacity_id, needs_review, legacy_pending
          FROM polish_designation_state;
        `);
        const magnetic = db.prepare("SELECT id FROM designation_choices WHERE category = 'effect' AND name = 'magnetic' COLLATE NOCASE")
          .get() as { id: number } | undefined;
        if (magnetic) {
          db.prepare(`
            INSERT OR IGNORE INTO polish_designations(polish_id, choice_id)
            SELECT polish_id, ? FROM polish_designation_state WHERE magnetic = 1
          `).run(magnetic.id);
        }
        db.exec('DROP TABLE polish_designation_state');
        db.exec('ALTER TABLE polish_designation_state_migrated RENAME TO polish_designation_state');
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }
  }
}
