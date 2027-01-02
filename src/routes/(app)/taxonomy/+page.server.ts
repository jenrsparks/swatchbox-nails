import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { currentUser } from '$lib/server/request-auth';
import { actions as adminActions } from '../admin/taxonomy/+page.server';

export const load: PageServerLoad = ({ cookies, url }) => {
  const user = currentUser(cookies);
  if (!user) {
    redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
  }
  if (user.role !== 'admin' || !user.adminMode) {
    error(403, "You don't have access to this area");
  }
  redirect(303, '/admin/taxonomy');
};

export const actions: Actions = adminActions as unknown as Actions;
