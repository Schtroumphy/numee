import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';

// Utilitaires partagés : déplacés dans src/testing.ts (@numee/db/testing, ADR 0005 §6).
export {
  MIGRATIONS_DIR,
  assertTestDatabase,
  cleanData,
  createTestDb,
  createTestPool,
  testDatabaseUrl,
  urlForDatabase,
} from '../src/testing';

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
