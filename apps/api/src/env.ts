import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { DEFAULT_TRUSTED_PROXIES, isValidProxyEntry } from './client-ip.js';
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
  /** Pairs TCP dont `X-Real-IP` est cru (IP ou CIDR) ; défaut : boucle locale et réseaux privés. */
  AUTH_TRUSTED_PROXIES: string[];
  /** Dossier des fichiers téléversés (absolu) ; défaut : `./uploads` depuis la racine du dépôt. */
  UPLOADS_DIR: string;
}

export interface ParseEnvOptions {
  /** Base de résolution d'un `UPLOADS_DIR` relatif ; défaut : racine du dépôt. */
  baseDir?: string;
}

/** Remonte jusqu'au dossier contenant `pnpm-workspace.yaml` ; repli : le dossier courant. */
export function findRepoRoot(
  startDir: string = path.dirname(fileURLToPath(import.meta.url)),
): string {
  let dir = path.resolve(startDir);
  for (;;) {
    if (existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

function uploadsDir(
  source: Record<string, string | undefined>,
  nodeEnv: string,
  baseDir: string | undefined,
): string {
  const configured = source['UPLOADS_DIR']?.trim();
  if (!configured && nodeEnv === 'production') {
    throw new Error(`${MESSAGES.invalidEnv} ${MESSAGES.missingUploadsDir}`);
  }
  const raw = configured || './uploads';
  if (raw.includes('\0')) throw new Error(`${MESSAGES.invalidEnv} ${MESSAGES.invalidUploadsDir}`);
  if (path.isAbsolute(raw)) return path.resolve(raw);
  if (nodeEnv === 'production') {
    throw new Error(`${MESSAGES.invalidEnv} ${MESSAGES.invalidUploadsDir}`);
  }
  return path.resolve(baseDir ?? findRepoRoot(), raw);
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
  | 'AUTH_TRUSTED_PROXIES'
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
  const proxies = (source['AUTH_TRUSTED_PROXIES'] ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
  if (!proxies.every(isValidProxyEntry)) {
    throw new Error(`${MESSAGES.invalidEnv} ${MESSAGES.invalidTrustedProxies}`);
  }
  return {
    BETTER_AUTH_SECRET: secret,
    AUTH_TRUSTED_PROXIES: proxies.length > 0 ? proxies : [...DEFAULT_TRUSTED_PROXIES],
    BETTER_AUTH_URL: origin,
    AUTH_TRUSTED_ORIGINS: trusted,
    AUTH_RATE_LIMIT_MAX: max.data,
    AUTH_RATE_LIMIT_WINDOW_S: windowS.data,
  };
}

/** Lit et valide l'environnement ; lève une erreur française si la configuration est inutilisable. */
export function parseEnv(
  source: Record<string, string | undefined> = process.env,
  options: ParseEnvOptions = {},
): ApiEnv {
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
    UPLOADS_DIR: uploadsDir(source, nodeEnv, options.baseDir),
  };
}
