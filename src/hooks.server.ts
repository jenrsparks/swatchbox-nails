import type { Handle, ServerInit } from '@sveltejs/kit';
import { startBackupScheduler } from '$lib/server/backup/scheduler';
import { withMutationBarrier } from '$lib/server/mutation-barrier';
import { resumePendingImports } from '$lib/server/bulk-import/importer';

export const init: ServerInit = () => {
  startBackupScheduler();
  resumePendingImports();
};

export const handle: Handle = async ({ event, resolve }) => {
  return withMutationBarrier(() => resolve(event));
};
