import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../src/schema/index';

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MIGRATIONS_DIR = path.join(PACKAGE_DIR, 'drizzle');

export function testDatabaseUrl(): string {
  const url = process.env['TEST_DATABASE_URL'];
  if (!url) {
    throw new Error('TEST_DATABASE_URL absente : le global-setup devait la définir.');
  }
  assertTestDatabase(url);
  return url;
}

/** Garde : on ne nettoie jamais une base dont le nom ne finit pas par _test. */
export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) {
    throw new Error(`Refus : la base « ${name} » ne se termine pas par _test.`);
  }
}

export function urlForDatabase(url: string, database: string): string {
  const u = new URL(url);
  u.pathname = `/${database}`;
  return u.toString();
}

export function createTestPool(url: string = testDatabaseUrl()): pg.Pool {
  assertTestDatabase(url);
  return new pg.Pool({ connectionString: url, max: 4 });
}

export function createTestDb(pool: pg.Pool) {
  return drizzle(pool, { schema });
}

/** Vide les données (pas le schéma). Les utilisateurs emportent leurs réglages par cascade. */
export async function cleanData(pool: pg.Pool): Promise<void> {
  await pool.query('DELETE FROM user_settings');
  await pool.query('DELETE FROM users');
}

export interface ScriptResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Lance un script du paquet en processus enfant (tsx), avec un environnement maîtrisé. */
export function runScript(
  script: 'migrate' | 'seed',
  env: Record<string, string | undefined>,
): ScriptResult {
  const baseEnv: Record<string, string | undefined> = {
    PATH: process.env['PATH'],
    HOME: process.env['HOME'],
  };
  const result = spawnSync('pnpm', ['exec', 'tsx', `src/${script}.ts`], {
    cwd: PACKAGE_DIR,
    env: { ...baseEnv, ...env },
    encoding: 'utf8',
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

export type Row = Record<string, string | number | boolean | Date | null>;

/** Requête typée : renvoie directement les lignes. */
export async function q(pool: pg.Pool, text: string, params?: unknown[]): Promise<Row[]> {
  const result = await pool.query<Row>(text, params);
  return result.rows;
}
