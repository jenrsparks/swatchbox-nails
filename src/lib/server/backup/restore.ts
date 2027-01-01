import Database from 'better-sqlite3';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { validateBackupArchive } from '../backup';

const exec = promisify(execFile);

export async function restoreBackup(archive: string): Promise<void> {
  const safeEntries = await validateBackupArchive(archive);
  const dataDir = process.env.DATA_DIR || join(process.cwd(), 'data');
  await mkdir(dataDir, { recursive: true });
  const staging = await mkdtemp(join(dataDir, '.swatchbox-restore-'));
  const extractDir = join(staging, 'archive');
  const previousDb = join(staging, 'previous.sqlite');
  const previousPhotos = join(staging, 'previous-photos');
  const liveDb = join(dataDir, 'swatchbox.sqlite');
  const liveDbWal = `${liveDb}-wal`;
  const liveDbShm = `${liveDb}-shm`;
  const livePhotos = join(dataDir, 'photos');
  let movedOldDb = false;
  let movedOldPhotos = false;
  let installedDb = false;
  let installedPhotos = false;

  try {
    await mkdir(extractDir);
    await exec('tar', ['-xzf', archive, '-C', extractDir], { maxBuffer: 8 * 1024 * 1024 });
    const restoredDb = join(extractDir, 'swatchbox.sqlite');
    const check = new Database(restoredDb, { readonly: true, fileMustExist: true });
    try {
      const integrity = check.pragma('integrity_check') as { integrity_check: string }[];
      if (integrity[0]?.integrity_check !== 'ok') throw new Error('The database integrity check failed.');
      const required = ['users', 'polishes', 'ratings', 'personal_notes', 'photos'];
      const tables = (check.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((row) => row.name);
      if (required.some((table) => !tables.includes(table))) throw new Error('Archive database is missing required Swatchbox tables.');
    } finally {
      check.close();
    }
    if (safeEntries.some((name) => name.startsWith('photos/'))) {
      const archivePhotos = join(extractDir, 'photos');
      await mkdir(archivePhotos, { recursive: true });
    }

    try {
      await rm(liveDbWal, { force: true });
      await rm(liveDbShm, { force: true });
      await rename(liveDb, previousDb);
      movedOldDb = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    try {
      await rename(livePhotos, previousPhotos);
      movedOldPhotos = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    await rename(restoredDb, liveDb);
    installedDb = true;
    const restoredPhotos = join(extractDir, 'photos');
    try {
      await rename(restoredPhotos, livePhotos);
      installedPhotos = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  } catch (error) {
    await rm(liveDbWal, { force: true });
    await rm(liveDbShm, { force: true });
    if (installedDb) await rm(liveDb, { force: true });
    if (installedPhotos) await rm(livePhotos, { recursive: true, force: true });
    if (movedOldDb) await rename(previousDb, liveDb);
    if (movedOldPhotos) await rename(previousPhotos, livePhotos);
    throw error;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
