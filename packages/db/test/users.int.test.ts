import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { users } from '../src/schema/index';
import { cleanData, createTestDb, createTestPool, q } from './helpers';

let pool: pg.Pool;
let db: ReturnType<typeof createTestDb>;

beforeAll(() => {
  pool = createTestPool();
  db = createTestDb(pool);
});
afterEach(async () => {
  await cleanData(pool);
});
afterAll(async () => {
  await pool.end();
});

describe('users (CA5)', () => {
  it("CA5 · le même email à l'identique est refusé (23505)", async () => {
    await db.insert(users).values({ email: 'a@x.fr' });
    await expect(db.insert(users).values({ email: 'a@x.fr' })).rejects.toMatchObject({
      cause: { code: '23505' },
    });
  });

  it('CA5 · A@x.fr puis a@X.fr : la seconde insertion est refusée (23505)', async () => {
    await db.insert(users).values({ email: 'A@x.fr' });
    await expect(db.insert(users).values({ email: 'a@X.fr' })).rejects.toMatchObject({
      cause: { code: '23505' },
    });
    const rows = await q(pool, 'SELECT count(*)::int AS n FROM users');
    expect(rows[0]?.n).toBe(1);
  });

  it('CA5 · des emails différents sont acceptés', async () => {
    await db.insert(users).values({ email: 'un@x.fr' });
    await db.insert(users).values({ email: 'deux@x.fr' });
    const rows = await q(pool, 'SELECT count(*)::int AS n FROM users');
    expect(rows[0]?.n).toBe(2);
  });

  it('CA5 · name est facultatif, email_verified vaut false par défaut', async () => {
    const [u] = await db.insert(users).values({ email: 'defaut@x.fr' }).returning();
    expect(u?.name).toBeNull();
    expect(u?.emailVerified).toBe(false);
  });

  it('CA5 · email non nul', async () => {
    await expect(
      pool.query('INSERT INTO users (id, email) VALUES ($1, NULL)', [
        '01900000-0000-7000-8000-000000000010',
      ]),
    ).rejects.toMatchObject({ code: '23502' });
  });
});
