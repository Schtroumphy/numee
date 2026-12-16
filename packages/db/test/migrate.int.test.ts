import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import {
  MIGRATIONS_DIR,
  createTestPool,
  runScript,
  testDatabaseUrl,
  urlForDatabase,
  q,
} from './helpers';
import { existsSync } from 'node:fs';

let pool: pg.Pool;

/** Nom de la base de test, dérivé de l'URL (pas de valeur en dur). */
function testDbName(): string {
  return decodeURIComponent(new URL(testDatabaseUrl()).pathname.slice(1));
}

async function journal(): Promise<string> {
  const rows = await q(
    pool,
    'SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id',
  );
  return JSON.stringify(rows);
}

async function snapshot(): Promise<string> {
  const cols = await pool.query(
    `SELECT table_name, column_name, data_type, is_nullable, column_default
       FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1, 2`,
  );
  const idx = await pool.query(
    `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1`,
  );
  return JSON.stringify([cols.rows, idx.rows]);
}

beforeAll(() => {
  pool = createTestPool();
});
afterAll(async () => {
  await pool.end();
});

describe('migrations (CA1, CA2)', () => {
  it('CA1 · le dossier de migrations versionné existe', () => {
    expect(existsSync(MIGRATIONS_DIR)).toBe(true);
  });

  it('CA1 · tables users et user_settings existent', async () => {
    const rows = await q(
      pool,
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`,
    );
    const names = rows.map((r) => r.table_name);
    expect(names).toEqual(expect.arrayContaining(['users', 'user_settings']));
  });

  it('CA1 · tables life_domains et annual_goals existent (xt2.1)', async () => {
    const rows = await q(
      pool,
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`,
    );
    expect(rows.map((r) => r.table_name)).toEqual(
      expect.arrayContaining(['life_domains', 'annual_goals']),
    );
  });

  it('CA2 · le journal compte les 7 migrations (0000 à 0006)', async () => {
    const rows = await q(pool, 'SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations');
    expect(rows[0]?.n).toBe(7);
  });

  it('CA1 · contraintes : clés primaires, FK cascade, unicité user_id, CHECK', async () => {
    const rows = await q(
      pool,
      `SELECT conrelid::regclass::text AS tbl, contype, pg_get_constraintdef(oid) AS def
         FROM pg_constraint WHERE connamespace = 'public'::regnamespace`,
    );
    const has = (tbl: string, type: string, re?: RegExp) =>
      rows.some((r) => r.tbl === tbl && r.contype === type && (!re || re.test(String(r.def))));
    expect(has('users', 'p')).toBe(true);
    expect(has('user_settings', 'p')).toBe(true);
    expect(has('user_settings', 'f', /REFERENCES users\(id\) ON DELETE CASCADE/)).toBe(true);
    expect(has('user_settings', 'c')).toBe(true);
    const uniqueOnUserId =
      has('user_settings', 'u', /\(user_id\)/) ||
      (await pool
        .query(
          `SELECT 1 FROM pg_indexes WHERE tablename = 'user_settings' AND indexdef ILIKE '%UNIQUE%' AND indexdef ILIKE '%(user_id)%'`,
        )
        .then((r) => (r.rowCount ?? 0) > 0));
    expect(uniqueOnUserId).toBe(true);
  });

  it('CA1 · index : unicité lower(email) et index sur user_id', async () => {
    const rows = await q(
      pool,
      `SELECT indexname, tablename, indexdef FROM pg_indexes WHERE schemaname = 'public'`,
    );
    const emailIdx = rows.find((r) => r.indexname === 'users_email_lower_uq');
    expect(emailIdx).toBeDefined();
    expect(emailIdx?.indexdef).toMatch(/UNIQUE/i);
    expect(emailIdx?.indexdef).toMatch(/lower\(/i);
    expect(
      rows.some((r) => r.tablename === 'user_settings' && /\(user_id\)/.test(String(r.indexdef))),
    ).toBe(true);
  });

  it('CA2 · relancer db:migrate ne change rien et retourne 0', async () => {
    const beforeJournal = await journal();
    const beforeSchema = await snapshot();
    const url = testDatabaseUrl();
    const first = runScript('migrate', { DATABASE_URL: url });
    const second = runScript('migrate', { DATABASE_URL: url });
    expect(first.status, first.stderr).toBe(0);
    expect(second.status, second.stderr).toBe(0);
    expect(await journal()).toBe(beforeJournal);
    expect(await snapshot()).toBe(beforeSchema);
  });

  it('CA1 · db:migrate sur une base vide la migre et retourne 0', async () => {
    const url = urlForDatabase(testDatabaseUrl(), 'numee_migrate_fresh_test');
    const admin = createTestPool(urlForDatabase(testDatabaseUrl(), testDbName()));
    await admin
      .query('DROP DATABASE IF EXISTS numee_migrate_fresh_test WITH (FORCE)')
      .catch(() => undefined);
    await admin.query('CREATE DATABASE numee_migrate_fresh_test');
    await admin.end();
    try {
      const result = runScript('migrate', { DATABASE_URL: url });
      expect(result.status, result.stderr).toBe(0);
      const fresh = createTestPool(url);
      const rows = await q(
        fresh,
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`,
      );
      await fresh.end();
      expect(rows.map((r) => r.table_name)).toEqual(
        expect.arrayContaining(['users', 'user_settings', 'life_domains', 'annual_goals']),
      );
    } finally {
      const cleanup = createTestPool(urlForDatabase(testDatabaseUrl(), testDbName()));
      await cleanup.query('DROP DATABASE IF EXISTS numee_migrate_fresh_test WITH (FORCE)');
      await cleanup.end();
    }
  });
});
