import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { createDb } from './client.js';
import { readDatabaseUrl } from './env.js';
import { isMain, runCli } from './run.js';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Applique les migrations en attente (journal `__drizzle_migrations`, donc idempotent). */
export async function runMigrations(databaseUrl: string): Promise<void> {
  const { db, close } = createDb(databaseUrl);
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    await close();
  }
}

if (isMain(import.meta.url)) {
  await runCli(async () => {
    await runMigrations(readDatabaseUrl());
    console.log('Migrations à jour.');
  });
}
