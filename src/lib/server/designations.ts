import type Database from 'better-sqlite3';

export type DesignationInput = { magnetic: boolean; opacityId: number | null; choiceIds: number[] };

export class DesignationValidationError extends Error {}

export function designationNameExists(db: Database.Database, name: string, exceptId?: number): boolean {
  const choices = db.prepare('SELECT id, name FROM designation_choices').all() as { id: number; name: string }[];
  return choices.some((choice) => choice.id !== exceptId && choice.name.toLocaleLowerCase() === name.toLocaleLowerCase());
}

export function readDesignationValues(
  db: Database.Database, magnetic: string, opacity: string, inclusions: string[], effects: string[]
): DesignationInput {
  if (!['', 'true', 'false'].includes(magnetic)) throw new DesignationValidationError('Magnetic must be true or false.');
  const lookup = db.prepare('SELECT id, name FROM designation_choices WHERE category = ?');
  const resolve = (category: string, name: string) => {
    const choices = lookup.all(category) as { id: number; name: string }[];
    const row = choices.find((item) => item.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
    if (!row) throw new DesignationValidationError(`Unknown ${category} choice: ${name}.`);
    return row.id;
  };
  const opacityId = opacity.trim() ? resolve('opacity', opacity) : null;
  const choiceIds = [...new Set([
    ...inclusions.filter(Boolean).map((value) => resolve('inclusion', value)),
    ...effects.filter(Boolean).map((value) => resolve('effect', value))
  ])];
  return { magnetic: magnetic === 'true', opacityId, choiceIds };
}

export function readDesignationForm(db: Database.Database, form: FormData): DesignationInput {
  if (form.getAll('opacity').length > 1 || form.getAll('magnetic').length > 1) {
    throw new DesignationValidationError('Choose at most one opacity and magnetic value.');
  }
  return readDesignationValues(db, String(form.get('magnetic') ?? ''), String(form.get('opacity') ?? ''),
    form.getAll('inclusion').map(String), form.getAll('effects').map(String));
}

export function saveDesignationValues(db: Database.Database, polishId: number, values: DesignationInput) {
  db.prepare('INSERT OR IGNORE INTO polish_designation_state(polish_id) VALUES (?)').run(polishId);
  db.prepare('UPDATE polish_designation_state SET magnetic = ?, opacity_id = ? WHERE polish_id = ?')
    .run(Number(values.magnetic), values.opacityId, polishId);
  db.prepare('DELETE FROM polish_designations WHERE polish_id = ?').run(polishId);
  const insert = db.prepare('INSERT INTO polish_designations(polish_id, choice_id) VALUES (?, ?)');
  for (const id of values.choiceIds) insert.run(polishId, id);
}
