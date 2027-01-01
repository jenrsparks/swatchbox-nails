import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getBrand } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { getDb } from '$lib/server/db';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = ({ cookies, params }) => {
  requireUser(cookies);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Brand not found');
  const brand = getBrand(id);
  if (!brand) error(404, 'Brand not found');
  return { brand };
};

export const actions: Actions = {
  addProductLine: async ({ request, cookies, params }) => {
    const user = requireUser(cookies);
    const brandId = Number(params.id);
    const name = String((await request.formData()).get('name') ?? '').trim();
    if (!Number.isInteger(brandId) || brandId <= 0) error(404, 'Brand not found');
    if (!name) return fail(400, { message: 'Product line name is required.' });
    const db = getDb();
    if (!db.prepare('SELECT id FROM brands WHERE id = ?').get(brandId)) error(404, 'Brand not found');
    try {
      const result = db.prepare('INSERT INTO product_lines(brand_id, name) VALUES (?, ?)').run(brandId, name);
      await writeCompletion({ actor: user.username, action: 'product_line.create', code: 'PRODUCT_LINE_CREATED', outcome: 'success' });
      redirect(303, `/brands/${brandId}/product-lines/${Number(result.lastInsertRowid)}`);
    } catch (error) {
      if (String(error).includes('UNIQUE')) return fail(400, { message: 'A product line with that name already exists for this brand.' });
      throw error;
    }
  }
};
