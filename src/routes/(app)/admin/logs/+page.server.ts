import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { readLogEntries } from '$lib/server/logging';
import { requireUser } from '$lib/server/request-auth';

export const load: PageServerLoad = async ({ cookies }) => {
  const user = requireUser(cookies);
  if (user.role !== 'admin') error(403, 'Administrator access is required');
  return { logs: await readLogEntries() };
};
