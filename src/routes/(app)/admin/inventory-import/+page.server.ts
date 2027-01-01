import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { parseCsv } from '$lib/server/bulk-import/csv';
import {
  createImportJob,
  getImportJob,
  getImportJobRows,
  getLatestImportJob,
  startImportJob
} from '$lib/server/bulk-import/importer';
import { requireAdmin, requireUser } from '$lib/server/request-auth';

export const load: PageServerLoad = ({ cookies, url }) => {
  const user = requireUser(cookies);
  requireAdmin(user);
  const requestedId = Number(url.searchParams.get('job') ?? '');
  const job = Number.isSafeInteger(requestedId) && requestedId > 0
    ? getImportJob(requestedId)
    : getLatestImportJob();
  return {
    job: job ?? null,
    rows: job ? getImportJobRows(job.id) : []
  };
};

export const actions: Actions = {
  upload: async ({ request, cookies }) => {
    const user = requireUser(cookies);
    requireAdmin(user);
    const form = await request.formData();
    const file = form.get('csv');
    if (!(file instanceof File) || !file.size) {
      return fail(400, { message: 'Choose a CSV file to import.' });
    }
    if (file.size > 25 * 1024 * 1024) {
      return fail(400, { message: 'CSV files must be 25 MB or smaller.' });
    }
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      return fail(400, { message: 'Choose a file with a .csv extension or text/csv type.' });
    }

    let parsed;
    try {
      parsed = parseCsv(await file.text());
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'The CSV could not be parsed.';
      return fail(400, { message: reason });
    }

    const jobId = createImportJob(file.name, user.username, parsed.rows);
    startImportJob(jobId);
    return { jobId };
  }
};
