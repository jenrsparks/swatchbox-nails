import { fail, redirect, error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getProductLine, getPolishOptions } from '$lib/server/catalog';
import { getDb } from '$lib/server/db';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = ({ cookies, params }) => {
  requireUser(cookies);
  const brandId = Number(params.brandId);
  const id = Number(params.lineId);
  const line = getProductLine(id);
  if (!line || line.brandId !== brandId) error(404, 'Product Line not found');
  const options = getPolishOptions().filter((product) => {
    const row = getDb().prepare('SELECT brand_id FROM polishes WHERE id = ?').get(product.id) as
      | { brand_id: number }
      | undefined;
    return row?.brand_id === brandId;
  });
  return { line, options };
};

export const actions: Actions = {
  saveProductLine: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const id = Number(form.get('id'));
    const brandId = Number(form.get('brandId'));
    const name = String(form.get('name') ?? '').trim();
    if (!name) return fail(400, { message: 'Product line name is required.' });
    const db = getDb();
    const line = db.prepare('SELECT brand_id FROM product_lines WHERE id = ?').get(id) as
      | { brand_id: number }
      | undefined;
    if (!line || line.brand_id !== brandId) error(404, 'Product Line not found');
    try {
      db.prepare('UPDATE product_lines SET name = ? WHERE id = ?').run(name, id);
    } catch (errorValue) {
      if (String(errorValue).includes('UNIQUE')) return fail(400, { message: 'A product line with that name already exists for this brand.' });
      throw errorValue;
    }

    const selectedIds = form.getAll('polishId').map((value) => Number(value));
    db.transaction(() => {
      db.prepare('UPDATE polishes SET product_line_id = NULL WHERE product_line_id = ? AND brand_id = ?').run(id, brandId);
      for (const polishId of selectedIds) {
        const polish = db.prepare('SELECT brand_id FROM polishes WHERE id = ?').get(polishId) as
          | { brand_id: number }
          | undefined;
        if (polish?.brand_id === brandId) {
          db.prepare('UPDATE polishes SET product_line_id = ? WHERE id = ?').run(id, polishId);
        }
      }
    })();
    await writeCompletion({ actor: user.username, action: 'product_line.update', code: 'PRODUCT_LINE_UPDATED', outcome: 'success' });
    redirect(303, `/brands/${brandId}/product-lines/${id}`);
  }
};
