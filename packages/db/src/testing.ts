/**
 * Utilitaires de test d'intégration partagés (`@numee/db/testing`, ADR 0005 §6).
 * À ne jamais importer depuis du code de production. N'importe pas Vitest.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema/index.js';

const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MIGRATIONS_DIR = path.join(PACKAGE_DIR, 'drizzle');
const ROOT_ENV = path.resolve(PACKAGE_DIR, '../../.env');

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

/** Vide les données (pas le schéma) : tables d'auth, objectifs, domaines et réglages d'abord, puis les utilisateurs. */
export async function cleanData(pool: pg.Pool): Promise<void> {
  await pool.query('DELETE FROM session');
  await pool.query('DELETE FROM account');
  await pool.query('DELETE FROM verification');
  await pool.query('DELETE FROM annual_goals');
  await pool.query('DELETE FROM life_domains');
  await pool.query('DELETE FROM user_settings');
  await pool.query('DELETE FROM users');
}

function resolveTestUrl(): string {
  try {
    process.loadEnvFile(ROOT_ENV);
  } catch {
    // .env facultatif : les variables peuvent venir de l'environnement.
  }
  const explicit = process.env['TEST_DATABASE_URL'];
  if (explicit) return explicit;
  const base = process.env['DATABASE_URL'];
  if (!base) {
    throw new Error(
      'DATABASE_URL introuvable. Copiez .env.example en .env (ou définissez TEST_DATABASE_URL) puis relancez.',
    );
  }
  return urlForDatabase(base, 'numee_test');
}

/** Global-setup Vitest réutilisable : crée la base `_test` si besoin, applique les migrations. */
export async function setupTestDatabase(): Promise<void> {
  const testUrl = resolveTestUrl();
  assertTestDatabase(testUrl);
  process.env['TEST_DATABASE_URL'] = testUrl;
  const dbName = decodeURIComponent(new URL(testUrl).pathname.replace(/^\//, ''));
  if (!/^[a-z0-9_]+$/.test(dbName)) {
    throw new Error(`Refus : nom de base de test invalide « ${dbName} » (attendu : [a-z0-9_]+).`);
  }

  const admin = new pg.Client({ connectionString: urlForDatabase(testUrl, 'postgres') });
  try {
    await admin.connect();
  } catch {
    throw new Error(
      'Connexion à la base impossible. Postgres est-il démarré (pnpm dev) ? Les tests d’intégration ne sont jamais ignorés.',
    );
  }
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }

  const pool = new pg.Pool({ connectionString: testUrl });
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await pool.end();
  }
}

export default setupTestDatabase;
