import { chmod, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MESSAGES } from '../messages.js';
import { ensureUploadsDir } from './ensure-dir.js';

const created: string[] = [];
async function tmp(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'numee-uploads-'));
  created.push(dir);
  return dir;
}

afterEach(async () => {
  for (const dir of created.splice(0)) {
    await chmod(dir, 0o755).catch(() => undefined);
    await rm(dir, { recursive: true, force: true });
  }
});

describe('ensureUploadsDir (CA8)', () => {
  it("CA8 · crée le dossier (et ses parents) s'il n'existe pas", async () => {
    const root = await tmp();
    const dir = path.join(root, 'a', 'b', 'uploads');
    await ensureUploadsDir(dir);
    expect((await stat(dir)).isDirectory()).toBe(true);
  });

  it('CA8 · idempotent : un dossier existant et son contenu sont conservés', async () => {
    const root = await tmp();
    const dir = path.join(root, 'uploads');
    await ensureUploadsDir(dir);
    await writeFile(path.join(dir, 'garde.png'), 'x');
    await ensureUploadsDir(dir);
    expect((await stat(path.join(dir, 'garde.png'))).isFile()).toBe(true);
  });

  // root ignore les permissions POSIX : le cas n'a de sens que pour un utilisateur ordinaire.
  it.skipIf(process.getuid?.() === 0)(
    'CA8 · dossier non inscriptible refusé, message français',
    async () => {
      const root = await tmp();
      const dir = path.join(root, 'ro');
      await ensureUploadsDir(dir);
      await chmod(dir, 0o555);
      await expect(ensureUploadsDir(dir)).rejects.toThrow(MESSAGES.uploadsDirNotWritable);
    },
  );

  it('CA8 · un chemin occupé par un fichier est refusé', async () => {
    const root = await tmp();
    const file = path.join(root, 'fichier');
    await writeFile(file, 'x');
    await expect(ensureUploadsDir(file)).rejects.toThrow();
  });

  // Déterministe, y compris sous root : un dossier sous un fichier régulier donne ENOTDIR.
  it("CA8 · cible sous un fichier régulier : message français, dossier et code d'erreur", async () => {
    const root = await tmp();
    const file = path.join(root, 'fichier');
    await writeFile(file, 'x');
    const target = path.join(file, 'uploads');
    const error = await ensureUploadsDir(target).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toContain(MESSAGES.uploadsDirNotWritable);
    expect(error?.message).toContain(target);
    expect(error?.message).toMatch(/ENOTDIR|EEXIST/);
    expect((error?.cause as NodeJS.ErrnoException).code).toMatch(/ENOTDIR|EEXIST/);
  });

  it.skipIf(process.getuid?.() === 0)(
    'CA8 · dossier sans droit de traversée (X_OK) refusé',
    async () => {
      const root = await tmp();
      const dir = path.join(root, 'noexec');
      await ensureUploadsDir(dir);
      await chmod(dir, 0o600);
      await expect(ensureUploadsDir(dir)).rejects.toThrow(MESSAGES.uploadsDirNotWritable);
    },
  );
});
