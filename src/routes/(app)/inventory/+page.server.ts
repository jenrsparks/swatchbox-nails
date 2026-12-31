import type { PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { getInventory, getTaxonomy, type CatalogFilter } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = async ({ cookies, url }) => {
  const user = requireUser(cookies);
  const filters: Required<CatalogFilter> = {
    search: url.searchParams.get('q') ?? '',
    brands: url.searchParams.getAll('brand'),
    types: url.searchParams.getAll('type'),
    colors: url.searchParams.getAll('color'),
    finishes: url.searchParams.getAll('finish'),
    effects: url.searchParams.getAll('effect'),
    sort: url.searchParams.get('sort') ?? 'name'
  };
  await writeCompletion({ actor: user.username, action: 'app.view', code: 'VIEW_COMPLETE', outcome: 'success' });
  return {
    inventory: getInventory(user.id, filters),
    totalPolishes: (getDb().prepare('SELECT COUNT(*) AS count FROM polishes').get() as { count: number }).count,
    taxonomy: getTaxonomy(),
    filters
  };
};
