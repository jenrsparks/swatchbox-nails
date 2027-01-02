import type { LayoutServerLoad } from './$types';
import { requireUser } from '$lib/server/request-auth';

export const load: LayoutServerLoad = ({ cookies }) => {
  return { user: requireUser(cookies) };
};
