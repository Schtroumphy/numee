import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit ne charge pas le .env racine : on le lit s'il existe (facultatif).
try {
  process.loadEnvFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'));
} catch {
  // .env absent : DATABASE_URL peut venir de l'environnement.
}

const url = process.env['DATABASE_URL']?.trim();
if (!url) {
  throw new Error('DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url },
});
