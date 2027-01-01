import type { PageServerLoad } from './$types';
import { getCollections, type CollectionFilter } from '$lib/server/catalog';
import { requireUser } from '$lib/server/request-auth';
import { writeCompletion } from '$lib/server/logging';

export const load: PageServerLoad = async ({ cookies, url }) => {
  const user = requireUser(cookies);
  const filters: Required<CollectionFilter> = {
    search: url.searchParams.get('q') ?? '',
    sort: url.searchParams.get('sort') ?? 'name'
  };
  await writeCompletion({ actor: user.username, action: 'app.view', code: 'VIEW_COMPLETE', outcome: 'success' });
  return { collections: getCollections(filters), filters };
};
