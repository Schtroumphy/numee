import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { eq } from 'drizzle-orm';
import { DEFAULT_USER_SETTINGS } from '@numee/domain';
import { users, userSettings } from '../src/schema/index';
import { cleanData, createTestDb, createTestPool, q } from './helpers';

let pool: pg.Pool;
let db: ReturnType<typeof createTestDb>;

async function newUser(email: string): Promise<string> {
  const [u] = await db.insert(users).values({ email }).returning();
  return u!.id;
}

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

describe('user_settings (CA4)', () => {
  it('CA4 · défauts SQL = DEFAULT_USER_SETTINGS du domaine (sans dérive)', async () => {
    const userId = await newUser('defaults@example.fr');
    const [s] = await db.insert(userSettings).values({ userId }).returning();
    expect(s).toMatchObject({
      timezone: DEFAULT_USER_SETTINGS.timezone,
      weekStart: DEFAULT_USER_SETTINGS.weekStart,
      reviewDay: DEFAULT_USER_SETTINGS.reviewDay,
      loadThreshold: DEFAULT_USER_SETTINGS.loadThreshold,
      loadPoints: DEFAULT_USER_SETTINGS.loadPoints,
    });
  });

  it('CA4 · valeurs PRD : Europe/Paris, lundi, dimanche, 12, 1 point par type', async () => {
    const userId = await newUser('prd@example.fr');
    const rows = await q(
      pool,
      'INSERT INTO user_settings (id, user_id) VALUES ($1, $2) RETURNING *',
      ['01900000-0000-7000-8000-000000000001', userId],
    );
    expect(rows[0]).toMatchObject({
      timezone: 'Europe/Paris',
      week_start: 1,
      review_day: 7,
      load_threshold: 12,
      load_points: { appointment: 1, outing: 1, todo: 1, sport: 1 },
    });
  });

  it('CA4 · user_id est non nul', async () => {
    await expect(
      pool.query('INSERT INTO user_settings (id, user_id) VALUES ($1, NULL)', [
        '01900000-0000-7000-8000-000000000002',
      ]),
    ).rejects.toMatchObject({ code: '23502' });
  });

  it('CA4 · un seul jeu de réglages par utilisateur (unicité user_id)', async () => {
    const userId = await newUser('unique@example.fr');
    await db.insert(userSettings).values({ userId });
    await expect(db.insert(userSettings).values({ userId })).rejects.toMatchObject({
      cause: { code: '23505' },
    });
  });

  it('CA4 · FK : user_id inexistant refusé', async () => {
    await expect(
      pool.query('INSERT INTO user_settings (id, user_id) VALUES ($1, $2)', [
        '01900000-0000-7000-8000-000000000003',
        '01900000-0000-7000-8000-0000000000ff',
      ]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it("CA4 · supprimer l'utilisateur supprime ses réglages en cascade", async () => {
    const userId = await newUser('cascade@example.fr');
    await db.insert(userSettings).values({ userId });
    await db.delete(users).where(eq(users.id, userId));
    const rows = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
    expect(rows).toHaveLength(0);
  });

  it('CA4 · CHECK : week_start, review_day hors 1..7 et seuil <= 0 refusés', async () => {
    const userId = await newUser('check@example.fr');
    const insert = (col: string, value: number) =>
      pool.query(`INSERT INTO user_settings (id, user_id, ${col}) VALUES ($1, $2, $3)`, [
        '01900000-0000-7000-8000-000000000004',
        userId,
        value,
      ]);
    await expect(insert('week_start', 0)).rejects.toMatchObject({ code: '23514' });
    await expect(insert('week_start', 8)).rejects.toMatchObject({ code: '23514' });
    await expect(insert('review_day', 0)).rejects.toMatchObject({ code: '23514' });
    await expect(insert('review_day', 8)).rejects.toMatchObject({ code: '23514' });
    await expect(insert('load_threshold', 0)).rejects.toMatchObject({ code: '23514' });
  });
});
