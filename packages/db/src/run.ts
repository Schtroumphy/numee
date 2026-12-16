import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { explainDatabaseError } from './errors.js';

/** Vrai si le module `metaUrl` est le point d'entrée du processus (et non un import). */
export function isMain(metaUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}

/** Exécute une commande CLI : code 0 en cas de succès, message français et code 1 sinon. */
export async function runCli(task: () => Promise<void>): Promise<void> {
  try {
    await task();
    process.exitCode = 0;
  } catch (error) {
    console.error(explainDatabaseError(error));
    process.exitCode = 1;
  }
}
