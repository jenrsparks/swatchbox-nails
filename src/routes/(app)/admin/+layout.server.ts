import { error, redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { currentUser } from '$lib/server/request-auth';

export const load: LayoutServerLoad = ({ cookies, url }) => {
  const user = currentUser(cookies);
  if (!user) {
    redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
  }
  if (user.role !== 'admin' || !user.adminMode) {
    error(403, "You don't have access to this area");
  }
};
