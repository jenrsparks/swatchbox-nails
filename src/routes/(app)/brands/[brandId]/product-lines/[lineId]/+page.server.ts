import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getProductLine } from '$lib/server/catalog';
import { getDb } from '$lib/server/db';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = ({ cookies, params }) => {
  requireUser(cookies);
  const id = Number(params.lineId);
  const brandId = Number(params.brandId);
  if (!Number.isInteger(id) || id <= 0) error(404, 'Product Line not found');
  const line = getProductLine(id);
  if (!line || line.brandId !== brandId) error(404, 'Product Line not found');
  return { line };
};

export const actions: Actions = {
  deleteProductLine: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    const form = await request.formData();
    const id = Number(form.get('id'));
    const brandId = Number(form.get('brandId'));
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) AS count FROM polishes WHERE product_line_id = ?').get(id) as { count: number }).count;
    if (count) return fail(400, { message: 'Reassign or clear the product line from associated products before deleting it.' });
    const line = db.prepare('SELECT brand_id FROM product_lines WHERE id = ?').get(id) as
      | { brand_id: number }
      | undefined;
    if (!line || line.brand_id !== brandId) error(404, 'Product Line not found');
    db.prepare('DELETE FROM product_lines WHERE id = ?').run(id);
    await writeCompletion({ actor: user.username, action: 'product_line.delete', code: 'PRODUCT_LINE_DELETED', outcome: 'success' });
    redirect(303, '/brands');
  }
};
