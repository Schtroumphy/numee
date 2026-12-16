import { z } from 'zod';
import { MESSAGES } from './messages.js';

export interface ApiEnv {
  DATABASE_URL: string;
  API_PORT: number;
  API_HOST: string;
}

const portSchema = z.coerce.number().int().min(1).max(65535);

/** Lit et valide l'environnement ; lève une erreur française si la configuration est inutilisable. */
export function parseEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  const databaseUrl = source['DATABASE_URL']?.trim();
  if (!databaseUrl) throw new Error(MESSAGES.missingDatabaseUrl);

  const port = portSchema.safeParse(source['API_PORT']?.trim() || 3000);
  if (!port.success) {
    throw new Error(`${MESSAGES.invalidEnv} API_PORT doit être un port valide (1 à 65535).`);
  }
  return {
    DATABASE_URL: databaseUrl,
    API_PORT: port.data,
    API_HOST: source['API_HOST']?.trim() || '0.0.0.0',
  };
}
