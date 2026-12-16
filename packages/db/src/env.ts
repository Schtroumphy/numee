import { DatabaseConfigError, MESSAGES } from './errors.js';

/** Lit `DATABASE_URL` ; lève une erreur française si elle est absente ou vide. */
export function readDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env['DATABASE_URL']?.trim();
  if (!url) throw new DatabaseConfigError(MESSAGES.missingDatabaseUrl);
  return url;
}
