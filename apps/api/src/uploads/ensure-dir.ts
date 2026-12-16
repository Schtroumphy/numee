import { access, constants, mkdir } from 'node:fs/promises';
import { MESSAGES } from '../messages.js';

/**
 * Crée le dossier d'uploads si besoin et vérifie qu'il est lisible, inscriptible et traversable
 * (appelé avant `listen`). L'erreur nomme le dossier et le code système (`cause` conservée).
 */
export async function ensureUploadsDir(dir: string): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
    await access(dir, constants.R_OK | constants.W_OK | constants.X_OK);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'inconnu';
    throw new Error(`${MESSAGES.uploadsDirNotWritable} Dossier : ${dir} (code ${code}).`, {
      cause: error,
    });
  }
}
