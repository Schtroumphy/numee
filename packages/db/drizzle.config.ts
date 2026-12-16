import { defineConfig } from 'drizzle-kit';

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
