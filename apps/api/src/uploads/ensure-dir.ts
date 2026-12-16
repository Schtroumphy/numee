import { access, constants, mkdir } from 'node:fs/promises';
import { MESSAGES } from '../messages.js';

/** Crée le dossier d'uploads si besoin et vérifie qu'il est inscriptible (appelé avant `listen`). */
export async function ensureUploadsDir(dir: string): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
    await access(dir, constants.W_OK);
  } catch {
    throw new Error(MESSAGES.uploadsDirNotWritable);
  }
}
