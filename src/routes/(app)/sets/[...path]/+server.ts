import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, url }) => {
  const path = params.path;
  if (!/^(?:new|[1-9]\d*(?:\/edit)?)$/.test(path)) error(404, 'Collection not found');
  redirect(308, `/collections/${path}${url.search}`);
};
