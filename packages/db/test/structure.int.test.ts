import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createTestPool, q } from './helpers';

/**
 * Tables sans `user_id` : liste blanche explicite (ADR 0007 §7). `verification` est une table
 * technique de Better Auth (jetons identifiés par `identifier`), pas une table métier.
 */
const TABLES_WITHOUT_USER_ID = ['verification'];

let pool: pg.Pool;
let tables: string[];

beforeAll(async () => {
  pool = createTestPool();
  const rows = await q(
    pool,
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`,
  );
  tables = rows.map((r) => r.table_name as string).filter((t) => !t.startsWith('__drizzle'));
});
afterAll(async () => {
  await pool.end();
});

describe('garde-fou de structure (CA3, CA4, CA8)', () => {
  it('le schéma public contient au moins users et user_settings', () => {
    expect(tables).toEqual(
      expect.arrayContaining([
        'users',
        'user_settings',
        'session',
        'account',
        'verification',
        'life_domains',
        'annual_goals',
      ]),
    );
  });

  it('CA3 · toute table a un id uuid, created_at, updated_at (timestamptz non nuls) et son trigger updated_at', async () => {
    for (const table of tables) {
      const cols = await q(
        pool,
        `SELECT column_name, data_type, is_nullable FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1`,
        [table],
      );
      const col = (n: string) => cols.find((c) => c.column_name === n);
      expect(col('id')?.data_type, `${table}.id`).toBe('uuid');
      for (const n of ['created_at', 'updated_at']) {
        expect(col(n)?.data_type, `${table}.${n}`).toBe('timestamp with time zone');
        expect(col(n)?.is_nullable, `${table}.${n}`).toBe('NO');
      }
      const trg = await q(
        pool,
        `SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
          WHERE t.tgrelid = $1::regclass AND NOT t.tgisinternal AND p.proname = 'set_updated_at'
            AND (t.tgtype & 2) = 2 AND (t.tgtype & 16) = 16`,
        [`public.${table}`],
      );
      expect(trg.length, `trigger BEFORE UPDATE set_updated_at sur ${table}`).toBeGreaterThan(0);
    }
  });

  it('CA8 · toute table métier (hors users) a user_id NOT NULL, indexé, FK vers users', async () => {
    for (const table of tables.filter(
      (t) => t !== 'users' && !TABLES_WITHOUT_USER_ID.includes(t),
    )) {
      const cols = await q(
        pool,
        `SELECT is_nullable, data_type FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'user_id'`,
        [table],
      );
      expect(cols, `${table}.user_id présent`).toHaveLength(1);
      expect(cols[0]?.is_nullable, `${table}.user_id NOT NULL`).toBe('NO');
      expect(cols[0]?.data_type).toBe('uuid');

      const idx = await q(
        pool,
        `SELECT i.indexrelid FROM pg_index i
          WHERE i.indrelid = $1::regclass AND i.indkey[0] = (
            SELECT attnum FROM pg_attribute WHERE attrelid = $1::regclass AND attname = 'user_id')`,
        [`public.${table}`],
      );
      expect(idx.length, `index dont la première colonne est ${table}.user_id`).toBeGreaterThan(0);

      const fk = await q(
        pool,
        `SELECT 1 FROM pg_constraint
          WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass`,
        [`public.${table}`],
      );
      expect(fk.length, `FK ${table}.user_id vers users`).toBeGreaterThan(0);
    }
  });
});
