import { z } from 'zod';
import { MESSAGES } from './messages.js';

export interface ApiEnv {
  DATABASE_URL: string;
  API_PORT: number;
  API_HOST: string;
  LOG_LEVEL: LogLevel;
  NODE_ENV: string;
  BETTER_AUTH_SECRET: string;
  /** Origine publique de l'application (sans chemin) ; fixe `Secure` du cookie si https. */
  BETTER_AUTH_URL: string;
  AUTH_TRUSTED_ORIGINS: string[];
  AUTH_RATE_LIMIT_MAX: number;
  AUTH_RATE_LIMIT_WINDOW_S: number;
}

export const AUTH_SECRET_MIN_LENGTH = 32;

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const logLevelSchema = z.enum(LOG_LEVELS);
const portSchema = z.coerce.number().int().min(1).max(65535);

const positiveInt = z.coerce.number().int().min(1);

function authEnv(
  source: Record<string, string | undefined>,
  nodeEnv: string,
): Pick<
  ApiEnv,
  | 'BETTER_AUTH_SECRET'
  | 'BETTER_AUTH_URL'
  | 'AUTH_TRUSTED_ORIGINS'
  | 'AUTH_RATE_LIMIT_MAX'
  | 'AUTH_RATE_LIMIT_WINDOW_S'
> {
  const secret = source['BETTER_AUTH_SECRET']?.trim();
  if (!secret) throw new Error(MESSAGES.missingAuthSecret);
  if (secret.length < AUTH_SECRET_MIN_LENGTH) throw new Error(MESSAGES.shortAuthSecret);
  if (nodeEnv === 'production' && secret.startsWith('change-me-')) {
    throw new Error(MESSAGES.placeholderAuthSecret);
  }

  const rawUrl = source['BETTER_AUTH_URL']?.trim() || 'http://localhost:5173';
  let origin: string;
  try {
    const url = new URL(rawUrl);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      throw new Error('chemin');
    }
    origin = url.origin;
  } catch {
    throw new Error(`${MESSAGES.invalidEnv} ${MESSAGES.invalidAuthUrl}`);
  }

  const trusted = (source['AUTH_TRUSTED_ORIGINS'] ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')
    .map((item) => {
      try {
        const url = new URL(item);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protocole');
        return url.origin;
      } catch {
        throw new Error(`${MESSAGES.invalidEnv} ${MESSAGES.invalidTrustedOrigins}`);
      }
    });

  const max = positiveInt.safeParse(source['AUTH_RATE_LIMIT_MAX']?.trim() || 5);
  if (!max.success) {
    throw new Error(`${MESSAGES.invalidEnv} AUTH_RATE_LIMIT_MAX doit être un entier positif.`);
  }
  const windowS = positiveInt.safeParse(source['AUTH_RATE_LIMIT_WINDOW_S']?.trim() || 60);
  if (!windowS.success) {
    throw new Error(`${MESSAGES.invalidEnv} AUTH_RATE_LIMIT_WINDOW_S doit être un entier positif.`);
  }
  return {
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: origin,
    AUTH_TRUSTED_ORIGINS: trusted,
    AUTH_RATE_LIMIT_MAX: max.data,
    AUTH_RATE_LIMIT_WINDOW_S: windowS.data,
  };
}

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
  const nodeEnv = source['NODE_ENV']?.trim() || 'development';
  return {
    ...authEnv(source, nodeEnv),
    NODE_ENV: nodeEnv,
    DATABASE_URL: databaseUrl,
    API_PORT: port.data,
    API_HOST: source['API_HOST']?.trim() || '0.0.0.0',
    LOG_LEVEL: logLevel.data,
  };
}
