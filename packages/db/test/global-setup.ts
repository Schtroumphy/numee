import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { MIGRATIONS_DIR, assertTestDatabase, urlForDatabase } from './helpers';

const ROOT_ENV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.env');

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

export default async function setup(): Promise<void> {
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
