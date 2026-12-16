import { z } from 'zod';
import { MESSAGES } from './messages.js';

export interface ApiEnv {
  DATABASE_URL: string;
  API_PORT: number;
  API_HOST: string;
  LOG_LEVEL: LogLevel;
}

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const logLevelSchema = z.enum(LOG_LEVELS);
const portSchema = z.coerce.number().int().min(1).max(65535);

/** Lit et valide l'environnement ; lève une erreur française si la configuration est inutilisable. */
export function parseEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  const databaseUrl = source['DATABASE_URL']?.trim();
  if (!databaseUrl) throw new Error(MESSAGES.missingDatabaseUrl);

  const port = portSchema.safeParse(source['API_PORT']?.trim() || 3000);
  if (!port.success) {
    throw new Error(`${MESSAGES.invalidEnv} API_PORT doit être un port valide (1 à 65535).`);
  }
  const logLevel = logLevelSchema.safeParse(source['LOG_LEVEL']?.trim() || 'info');
  if (!logLevel.success) {
    throw new Error(
      `${MESSAGES.invalidEnv} LOG_LEVEL doit être l'une des valeurs : ${LOG_LEVELS.join(', ')}.`,
    );
  }
  return {
    DATABASE_URL: databaseUrl,
    API_PORT: port.data,
    API_HOST: source['API_HOST']?.trim() || '0.0.0.0',
    LOG_LEVEL: logLevel.data,
  };
}
