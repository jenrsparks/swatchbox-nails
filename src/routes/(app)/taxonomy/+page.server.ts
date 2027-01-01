import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getTaxonomy } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { getDb } from '$lib/server/db';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = ({ cookies }) => {
  requireUser(cookies);
  return { taxonomy: getTaxonomy() };
};

export const actions: Actions = {
  addType: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    if (!name) return fail(400, { message: 'Nail care type name is required.' });
    try { getDb().prepare('INSERT INTO nail_care_types(name) VALUES (?)').run(name); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That type already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'type.create', code: 'TYPE_CREATED', outcome: 'success' });
    redirect(303, '/taxonomy');
  },
  updateType: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    try { getDb().prepare('UPDATE nail_care_types SET name = ? WHERE id = ?').run(name, Number(form.get('id'))); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That type already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'type.update', code: 'TYPE_UPDATED', outcome: 'success' });
    redirect(303, '/taxonomy');
  },
  deleteType: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    try { getDb().prepare('DELETE FROM nail_care_types WHERE id = ?').run(Number((await request.formData()).get('id'))); }
    catch (error) { if (String(error).includes('FOREIGN KEY')) return fail(400, { message: 'Reassign products before removing this nail care type.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'type.delete', code: 'TYPE_DELETED', outcome: 'success' });
    redirect(303, '/taxonomy');
  },
  addTag: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const category = String(form.get('category') ?? '').trim();
    const name = String(form.get('name') ?? '').trim();
    if (!['color', 'finish', 'effect'].includes(category) || !name) return fail(400, { message: 'Choose a tag category and name.' });
    try { getDb().prepare('INSERT INTO tags(category, name) VALUES (?, ?)').run(category, name); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That tag already exists in this category.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'tag.create', code: 'TAG_CREATED', outcome: 'success' });
    redirect(303, '/taxonomy');
  },
  renameTag: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    try { getDb().prepare('UPDATE tags SET name = ? WHERE id = ?').run(name, Number(form.get('id'))); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That tag already exists in this category.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'tag.rename', code: 'TAG_RENAMED', outcome: 'success' });
    redirect(303, '/taxonomy');
  },
  deleteTag: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    getDb().prepare('DELETE FROM tags WHERE id = ?').run(Number((await request.formData()).get('id')));
    await writeCompletion({ actor: user.username, action: 'tag.delete', code: 'TAG_DELETED', outcome: 'success' });
    redirect(303, '/taxonomy');
  }
};
