import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..', '..');
export const ENV_FILE_MISSING_MESSAGE =
  'Fichier .env introuvable. Copiez .env.example en .env puis relancez.';

/** Analyse le contenu d'un fichier .env (fonction pure) : KEY=valeur, commentaires # ignorés. */
export function parseEnv(text) {
  const env = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (/^(".*"|'.*')$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '').trim();
    env[key] = value;
  }
  return env;
}

/** Quitte avec le code 1 et le message français si le fichier .env est absent. */
export function requireEnvFile({
  path = resolve(ROOT, '.env'),
  exists = existsSync,
  error = console.error,
  exit = process.exit,
} = {}) {
  if (!exists(path)) {
    error(ENV_FILE_MISSING_MESSAGE);
    exit(1);
    return false;
  }
  return true;
}

/** Lit .env (vide si absent) et le fusionne sous process.env. */
export function loadEnv(path = resolve(ROOT, '.env')) {
  const fromFile = existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
  return { ...fromFile, ...process.env };
}
