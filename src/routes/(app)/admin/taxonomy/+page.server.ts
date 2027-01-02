import { fail, redirect, error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getTaxonomy } from '$lib/server/catalog';
import { requireAdmin, requireUser } from '$lib/server/request-auth';
import { getDb } from '$lib/server/db';
import { writeCompletion } from '$lib/server/logging';
import { designationNameExists } from '$lib/server/designations';

export const load: PageServerLoad = ({ cookies }) => {
  const user = requireUser(cookies);
  if (user.role !== 'admin') error(403, 'Administrator access is required');
  return { taxonomy: getTaxonomy(), canManageDesignations: user.adminMode };
};

export const actions: Actions = {
  addType: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    if (!name) return fail(400, { message: 'Nail care type name is required.' });
    try { getDb().prepare('INSERT INTO nail_care_types(name) VALUES (?)').run(name); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That type already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'type.create', code: 'TYPE_CREATED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  updateType: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    try { getDb().prepare('UPDATE nail_care_types SET name = ? WHERE id = ?').run(name, Number(form.get('id'))); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That type already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'type.update', code: 'TYPE_UPDATED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  deleteType: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    try { getDb().prepare('DELETE FROM nail_care_types WHERE id = ?').run(Number((await request.formData()).get('id'))); }
    catch (error) { if (String(error).includes('FOREIGN KEY')) return fail(400, { message: 'Reassign products before removing this nail care type.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'type.delete', code: 'TYPE_DELETED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  addTag: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const category = String(form.get('category') ?? '').trim();
    const name = String(form.get('name') ?? '').trim();
    if (category !== 'color' || !name) return fail(400, { message: 'Choose a tag category and name.' });
    try { getDb().prepare('INSERT INTO tags(category, name) VALUES (?, ?)').run(category, name); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That tag already exists in this category.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'tag.create', code: 'TAG_CREATED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  renameTag: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    try { getDb().prepare('UPDATE tags SET name = ? WHERE id = ?').run(name, Number(form.get('id'))); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That tag already exists in this category.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'tag.rename', code: 'TAG_RENAMED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  deleteTag: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    getDb().prepare('DELETE FROM tags WHERE id = ?').run(Number((await request.formData()).get('id')));
    await writeCompletion({ actor: user.username, action: 'tag.delete', code: 'TAG_DELETED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  addDesignation: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const category = String(form.get('category') ?? '');
    const name = String(form.get('name') ?? '').trim();
    if (!['inclusion', 'opacity', 'effect'].includes(category) || !name) {
      return fail(400, { message: 'Choose a category and a valid, non-reserved name.' });
    }
    if (designationNameExists(getDb(), name)) return fail(400, { message: 'That designation name already exists.' });
    try { getDb().prepare('INSERT INTO designation_choices(category, name) VALUES (?, ?)').run(category, name); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That designation name already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'designation.create', code: 'DESIGNATION_CREATED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  renameDesignation: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    if (!name) return fail(400, { message: 'Choose a valid name.' });
    if (designationNameExists(getDb(), name, Number(form.get('id')))) return fail(400, { message: 'That designation name already exists.' });
    try {
      const result = getDb().prepare('UPDATE designation_choices SET name = ? WHERE id = ?').run(name, Number(form.get('id')));
      if (!result.changes) return fail(404, { message: 'Designation not found.' });
    } catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'That designation name already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'designation.rename', code: 'DESIGNATION_RENAMED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  },
  deleteDesignation: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    try {
      const result = getDb().prepare('DELETE FROM designation_choices WHERE id = ?').run(Number((await request.formData()).get('id')));
      if (!result.changes) return fail(404, { message: 'Designation not found.' });
    } catch (error) { if (String(error).includes('FOREIGN KEY')) return fail(400, { message: 'Reassign products before removing this designation.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'designation.delete', code: 'DESIGNATION_DELETED', outcome: 'success' });
    redirect(303, '/admin/taxonomy');
  }
};
