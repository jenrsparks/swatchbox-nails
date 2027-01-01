import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chmod, copyFile, mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import { getDb } from './db';
import { withMutationBarrier } from './mutation-barrier';

const exec = promisify(execFile);
const dataDirectory = () => process.env.DATA_DIR || join(process.cwd(), 'data');
const backupDirectory = () => process.env.BACKUP_DIR || join(process.cwd(), 'backups');
const filenamePattern = /^[0-9a-f-]+\.webp$/i;
const backupFilenamePattern = /^swatchbox-backup-.+\.tar\.gz$/;

export function getBackupPath(name: string): string | null {
  if (!backupFilenamePattern.test(name) || name.includes('/') || name.includes('\\')) return null;
  return join(backupDirectory(), name);
}

async function archiveFiles(archive: string): Promise<string[]> {
  const { stdout } = await exec('tar', ['-tzf', archive], { maxBuffer: 8 * 1024 * 1024 });
  return stdout.split('\n').filter(Boolean).map((name) => name.replace(/^\.\//, '')).filter(Boolean);
}
export async function listBackups(): Promise<{ name: string; size: number; created: number }[]> {
  const directory = backupDirectory();
  await mkdir(directory, { recursive: true });
  const names = (await readdir(directory)).filter((name) => /^swatchbox-backup-.+\.tar\.gz$/.test(name));
  const entries = await Promise.all(names.map(async (name) => {
    const details = await stat(join(directory, name));
    return { name, size: details.size, created: details.mtimeMs };
  }));
  return entries.sort((a, b) => b.name.localeCompare(a.name));
}

export function createBackup(): Promise<{ name: string; size: number }> {
  return withMutationBarrier(async () => {
    const targetDir = backupDirectory();
    await mkdir(targetDir, { recursive: true });
    const suffix = new Date().toISOString().replace(/[:.]/g, '-');
    const archiveName = `swatchbox-backup-${suffix}-${randomUUID().slice(0, 8)}.tar.gz`;
    const archive = join(targetDir, archiveName);
    const temporaryArchive = join(targetDir, `.${archiveName}.partial`);
    const staging = await mkdtemp(join(targetDir, '.swatchbox-stage-'));
    const snapshotPath = join(staging, 'swatchbox.sqlite');
    const photoStage = join(staging, 'photos');
    await mkdir(photoStage);

    try {
      await getDb().backup(snapshotPath);
      const snapshot = new Database(snapshotPath, { readonly: true, fileMustExist: true });
      let files: string[];
      try {
        files = (snapshot.prepare('SELECT filename FROM photos ORDER BY id').all() as { filename: string }[])
          .map((photo) => photo.filename);
      } finally {
        snapshot.close();
      }
      if (files.some((name) => !filenamePattern.test(name))) throw new Error('Photo manifest contains an unsafe filename.');
      await Promise.all(files.map((name) => copyFile(join(dataDirectory(), 'photos', name), join(photoStage, name))));
      await exec('tar', ['-czf', temporaryArchive, '-C', staging, 'swatchbox.sqlite', 'photos'], { maxBuffer: 8 * 1024 * 1024 });
      const contents = await archiveFiles(temporaryArchive);
      if (!contents.includes('swatchbox.sqlite') || files.some((name) => !contents.includes(`photos/${name}`))) {
        throw new Error('The generated backup did not contain its complete database and photo snapshot.');
      }
      await chmod(temporaryArchive, 0o600);
      await rename(temporaryArchive, archive);
      const successful = await listBackups();
      for (const old of successful.slice(3)) await rm(join(targetDir, old.name));
      const details = await stat(archive);
      return { name: archiveName, size: details.size };
    } catch (error) {
      await rm(temporaryArchive, { force: true });
      throw error;
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  });
}

export async function validateBackupArchive(archive: string): Promise<string[]> {
  const names = await archiveFiles(archive);
  if (!names.includes('swatchbox.sqlite')) throw new Error('Archive does not contain swatchbox.sqlite.');
  for (const name of names) {
    if (name !== 'swatchbox.sqlite' && name !== 'photos' && name !== 'photos/' && !name.startsWith('photos/')) {
      throw new Error(`Archive contains an unexpected path: ${name}`);
    }
    if (name.startsWith('photos/') && name !== 'photos/' && !filenamePattern.test(name.slice('photos/'.length))) {
      throw new Error(`Archive contains an unsafe photo path: ${name}`);
    }
  }
  const { stdout } = await exec('tar', ['-tvzf', archive], { maxBuffer: 8 * 1024 * 1024 });
  for (const line of stdout.split('\n').filter(Boolean)) {
    const kind = line[0];
    if (kind !== '-' && kind !== 'd') throw new Error('Archive contains a link or unsupported filesystem entry.');
  }
  return names;
}
