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
  addBrand: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    const website = String(form.get('website') ?? '').trim();
    if (!name) return fail(400, { message: 'Brand name is required.' });
    try { getDb().prepare('INSERT INTO brands(name, website) VALUES (?, ?)').run(name, website); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'A brand with that name already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'brand.create', code: 'BRAND_CREATED', outcome: 'success' });
    redirect(303, '/brands');
  },
  updateBrand: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const name = String(form.get('name') ?? '').trim();
    const website = String(form.get('website') ?? '').trim();
    if (!name) return fail(400, { message: 'Brand name is required.' });
    try { getDb().prepare('UPDATE brands SET name = ?, website = ? WHERE id = ?').run(name, website, Number(form.get('id'))); }
    catch (error) { if (String(error).includes('UNIQUE')) return fail(400, { message: 'A brand with that name already exists.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'brand.update', code: 'BRAND_UPDATED', outcome: 'success' });
    redirect(303, '/brands');
  },
  deleteBrand: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    try { getDb().prepare('DELETE FROM brands WHERE id = ?').run(Number((await request.formData()).get('id'))); }
    catch (error) { if (String(error).includes('FOREIGN KEY')) return fail(400, { message: 'Reassign or delete associated products before removing this brand.' }); throw error; }
    await writeCompletion({ actor: user.username, action: 'brand.delete', code: 'BRAND_DELETED', outcome: 'success' });
    redirect(303, '/brands');
  }
};
