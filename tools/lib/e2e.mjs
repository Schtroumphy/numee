// Logique pure de la pile e2e (ADR 0009) : aucune entrée/sortie, testable sans Docker ni réseau.

import { randomBytes } from 'node:crypto';

export const DEFAULT_E2E_API_PORT = 3100;
export const DEFAULT_E2E_WEB_PORT = 5273;
export const E2E_DATABASE_NAME = 'numee_e2e';
export const E2E_INSTALL_HINT = 'Lancez « pnpm e2e:install » pour télécharger le navigateur.';

const DATABASE_NAME_PATTERN = /^[a-z0-9_]+$/;
const DEFAULT_DEV_PORTS = { API_PORT: 3000, WEB_PORT: 5173, POSTGRES_PORT: 5432 };

/**
 * Lit un port entier valide (1 à 65535) dans `env[name]`, ou `fallback` si absent/vide.
 * @param {Record<string, string | undefined>} env
 * @param {string} name
 * @param {number} fallback
 * @returns {number}
 * @throws {Error} message français si la valeur n'est pas un port valide.
 */
function readPort(env, name, fallback) {
  const raw = env[name]?.trim();
  if (raw === undefined) return fallback;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} doit être un port valide (1 à 65535), valeur reçue : « ${raw} ».`);
  }
  return port;
}

/**
 * Remplace la base d'une URL PostgreSQL (pur) et écarte les paramètres de requête et le fragment :
 * l'URL e2e dérivée ne reprend jamais ceux de DATABASE_URL (ex. `?sslmode=disable`, `?host=…`).
 * Une E2E_DATABASE_URL explicite n'y passe pas : `assertE2eTarget` refuse tout paramètre.
 * @param {string} url
 * @param {string} database
 * @returns {string}
 */
export function withDatabase(url, database) {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString();
}

/**
 * Garde de base : seule une base dont le nom finit par `_e2e` (et limité à `[a-z0-9_]`) est acceptée.
 * Refuse notamment `numee` et `numee_test`. Renvoie le nom de la base.
 * @param {string} url URL PostgreSQL
 * @returns {string} nom de la base e2e
 * @throws {Error} message français si l'URL est illisible ou la base interdite.
 */
export function assertE2eDatabase(url) {
  let name;
  try {
    name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    throw new Error("L'URL de la base e2e est illisible.");
  }
  if (!DATABASE_NAME_PATTERN.test(name) || !name.endsWith('_e2e')) {
    throw new Error(
      `Refus : la base « ${name} » ne se termine pas par _e2e (ou son nom est invalide).`,
    );
  }
  return name;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Garde de cible : la base e2e est créée/supprimée dans le conteneur `db` (psql), alors que les
 * migrations et l'API visent l'hôte et le port de l'URL. Les deux doivent donc désigner la même
 * instance : hôte local, port = POSTGRES_PORT, aucun paramètre de requête de redirection
 * (`host`, `hostaddr`, `port`, `service`…), utilisateur identique à POSTGRES_USER s'il est défini.
 * @param {string} url URL PostgreSQL
 * @param {{ postgresPort: number, postgresUser?: string }} expected
 * @throws {Error} message français si l'URL vise autre chose que le conteneur `db`.
 */
export function assertE2eTarget(url, { postgresPort, postgresUser }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("L'URL de la base e2e est illisible.");
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Refus : l'hôte « ${parsed.hostname} » de la base e2e n'est pas local (localhost, 127.0.0.1 ou [::1]).`,
    );
  }
  const port = parsed.port === '' ? 5432 : Number(parsed.port);
  if (port !== postgresPort) {
    throw new Error(
      `Refus : le port ${port} de la base e2e diffère de POSTGRES_PORT (${postgresPort}).`,
    );
  }
  if ([...parsed.searchParams.keys()].length > 0) {
    throw new Error(
      "Refus : l'URL de la base e2e ne doit comporter aucun paramètre de requête (host, hostaddr, port…).",
    );
  }
  const user = decodeURIComponent(parsed.username);
  if (postgresUser !== undefined && user !== postgresUser) {
    throw new Error(
      `Refus : l'utilisateur « ${user} » de la base e2e diffère de POSTGRES_USER (« ${postgresUser} »).`,
    );
  }
}

/**
 * Construit la configuration e2e depuis l'environnement (`.env` fusionné sous `process.env`).
 * Défauts : API 3100, web 5273, base `numee_e2e` dérivée de `DATABASE_URL`.
 * Les ports doivent être valides et tous distincts (API/web e2e, API/web de dev, PostgreSQL).
 * @param {Record<string, string | undefined>} env
 * @returns {{ apiPort: number, webPort: number, databaseUrl: string, database: string, dbUser: string }}
 * @throws {Error} message français si la configuration est inutilisable.
 */
export function resolveE2eConfig(env) {
  const apiPort = readPort(env, 'E2E_API_PORT', DEFAULT_E2E_API_PORT);
  const webPort = readPort(env, 'E2E_WEB_PORT', DEFAULT_E2E_WEB_PORT);
  const devApi = readPort(env, 'API_PORT', DEFAULT_DEV_PORTS.API_PORT);
  const devWeb = readPort(env, 'WEB_PORT', DEFAULT_DEV_PORTS.WEB_PORT);
  const postgres = readPort(env, 'POSTGRES_PORT', DEFAULT_DEV_PORTS.POSTGRES_PORT);

  const named = [
    ['E2E_API_PORT', apiPort],
    ['E2E_WEB_PORT', webPort],
    ['API_PORT', devApi],
    ['WEB_PORT', devWeb],
    ['POSTGRES_PORT', postgres],
  ];
  for (let i = 0; i < named.length; i += 1) {
    for (let j = i + 1; j < named.length; j += 1) {
      if (named[i][1] === named[j][1]) {
        throw new Error(
          `Les ports ${named[i][0]} et ${named[j][0]} doivent être distincts (valeur ${named[i][1]}).`,
        );
      }
    }
  }

  let databaseUrl = env['E2E_DATABASE_URL']?.trim();
  if (!databaseUrl) {
    const base = env['DATABASE_URL']?.trim();
    if (!base) {
      throw new Error('DATABASE_URL (ou E2E_DATABASE_URL) est absente : vérifiez le fichier .env.');
    }
    try {
      databaseUrl = withDatabase(base, E2E_DATABASE_NAME);
    } catch {
      throw new Error('DATABASE_URL est illisible : vérifiez le fichier .env.');
    }
  }
  const database = assertE2eDatabase(databaseUrl);
  assertE2eTarget(databaseUrl, {
    postgresPort: postgres,
    postgresUser: env['POSTGRES_USER']?.trim() || undefined,
  });
  const dbUser = decodeURIComponent(new URL(databaseUrl).username);
  return { apiPort, webPort, databaseUrl, database, dbUser };
}

/**
 * Instructions SQL de réinitialisation de la base e2e (suppression forcée puis création).
 * @param {string} database nom de base, validé par la garde `_e2e`
 * @returns {{ drop: string, create: string }}
 * @throws {Error} si le nom n'est pas une base e2e valide.
 */
export function buildResetSql(database) {
  assertE2eDatabase(`postgresql://x@localhost/${database}`);
  return {
    drop: `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`,
    create: `CREATE DATABASE ${database}`,
  };
}

/**
 * Arguments de `docker compose` pour exécuter une instruction SQL sur la base d'administration.
 * @param {{ dbUser: string }} config
 * @param {string} sql
 * @returns {string[]}
 */
export function buildPsqlArgs(config, sql) {
  return [
    'compose',
    'exec',
    '-T',
    'db',
    'psql',
    '-v',
    'ON_ERROR_STOP=1',
    '-U',
    config.dbUser,
    '-d',
    'postgres',
    '-c',
    sql,
  ];
}

/**
 * Environnement explicite de l'API e2e (aucun héritage des variables de dev).
 * @param {{ apiPort: number, webPort: number, databaseUrl: string }} config
 * @param {Record<string, string | undefined>} [_parentEnv] environnement parent : volontairement ignoré (aucun héritage)
 * @param {string} [secret] secret Better Auth ; par défaut aléatoire (64 caractères) à chaque appel
 * @returns {Record<string, string>}
 */
export function buildApiEnv(config, _parentEnv = {}, secret = randomBytes(32).toString('hex')) {
  void _parentEnv;
  return {
    DATABASE_URL: config.databaseUrl,
    API_PORT: String(config.apiPort),
    API_HOST: '127.0.0.1',
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: `http://localhost:${config.webPort}`,
    AUTH_TRUSTED_ORIGINS: `http://127.0.0.1:${config.webPort}`,
    AUTH_RATE_LIMIT_MAX: '1000',
    AUTH_TRUSTED_PROXIES: '127.0.0.0/8,::1',
    LOG_LEVEL: 'info',
  };
}

/**
 * Environnement explicite du web e2e (build et preview) : ports e2e, vus par `vite.config.ts`.
 * @param {{ apiPort: number, webPort: number }} config
 * @returns {Record<string, string>}
 */
export function buildWebEnv(config, _parentEnv = {}) {
  void _parentEnv;
  return { API_PORT: String(config.apiPort), WEB_PORT: String(config.webPort) };
}

/**
 * Environnement de la migration : uniquement l'URL de la base e2e (prioritaire sur `.env`).
 * @param {{ databaseUrl: string }} config
 * @returns {Record<string, string>}
 */
export function buildMigrateEnv(config) {
  assertE2eDatabase(config.databaseUrl);
  return { DATABASE_URL: config.databaseUrl };
}

/**
 * Variables du processus hôte indispensables à un enfant (chemin des exécutables, etc.).
 * @param {Record<string, string | undefined>} env
 * @returns {Record<string, string>}
 */
export function pickBaseEnv(env) {
  const keys = ['PATH', 'HOME', 'USER', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM'];
  /** @type {Record<string, string>} */
  const out = {};
  for (const key of keys) {
    const value = env[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/**
 * Décide si les ports e2e sont libres. Jamais de réutilisation d'un serveur existant.
 * @param {{ apiPort: number, webPort: number, busy: Iterable<number> }} input `busy` : ports déjà en écoute
 * @returns {{ outcome: 'ok' } | { outcome: 'failed', message: string }}
 */
export function decidePorts({ apiPort, webPort, busy }) {
  const taken = new Set(busy);
  if (taken.has(apiPort)) {
    return {
      outcome: 'failed',
      message: `Le port ${apiPort} est déjà utilisé. Changez E2E_API_PORT dans .env ou libérez le port.`,
    };
  }
  if (taken.has(webPort)) {
    return {
      outcome: 'failed',
      message: `Le port ${webPort} est déjà utilisé. Changez E2E_WEB_PORT dans .env ou libérez le port.`,
    };
  }
  return { outcome: 'ok' };
}

/**
 * Extrait de la sortie de `playwright install --dry-run` les dossiers d'installation et
 * signale ceux qui n'existent pas.
 * @param {string} output
 * @param {(path: string) => boolean} exists
 * @returns {{ locations: string[], missing: string[] }}
 */
export function parseBrowserDryRun(output, exists) {
  const locations = [];
  for (const line of output.split(/\r?\n/)) {
    const match = /^\s*Install location:\s*(.+?)\s*$/.exec(line);
    if (match) locations.push(match[1]);
  }
  return { locations, missing: locations.filter((location) => !exists(location)) };
}

/**
 * Décide si le navigateur est installé. Une liste vide (sortie illisible) est traitée comme absente.
 * @param {{ locations: string[], missing: string[] }} parsed
 * @returns {{ outcome: 'ok' } | { outcome: 'failed', message: string }}
 */
export function decideBrowser({ locations, missing }) {
  if (locations.length > 0 && missing.length === 0) return { outcome: 'ok' };
  return {
    outcome: 'failed',
    message: `Le navigateur Chromium de Playwright n'est pas installé. ${E2E_INSTALL_HINT}`,
  };
}

/**
 * Cause réelle d'un échec de la sonde `playwright install --dry-run` (pnpm absent, dépendances
 * non installées…), ou `null` si la sonde a réussi.
 * @param {{ error?: Error & { code?: string }, status: number | null, stderr?: string }} probe
 * @returns {string | null}
 */
export function describeProbeFailure({ error, status, stderr = '' }) {
  if (error) {
    return error.code === 'ENOENT'
      ? 'pnpm est introuvable dans le PATH : installez pnpm (corepack enable).'
      : `Impossible de lancer la vérification du navigateur : ${error.message}`;
  }
  if (status !== 0) {
    const detail = stderr.trim().split(/\r?\n/).slice(-3).join(' ');
    return `La vérification du navigateur a échoué (code ${status ?? 'inconnu'}) : dépendances non installées ? Lancez « pnpm install ».${detail ? ` Détail : ${detail}` : ''}`;
  }
  return null;
}

/**
 * Décide si la pile est prête d'après les codes HTTP de `/health` (API) et `/api/health` (via le web).
 * @param {{ api: number | null, web: number | null }} status code HTTP, `null` si injoignable
 * @returns {{ ready: boolean, message?: string }}
 */
export function decideReady({ api, web }) {
  const ok = (code) => code !== null && code >= 200 && code < 300;
  if (!ok(api)) {
    return {
      ready: false,
      message: `API e2e injoignable sur /health (statut : ${api ?? 'aucun'}).`,
    };
  }
  if (!ok(web)) {
    return {
      ready: false,
      message: `Web e2e ou proxy /api injoignable sur /api/health (statut : ${web ?? 'aucun'}).`,
    };
  }
  return { ready: true };
}
