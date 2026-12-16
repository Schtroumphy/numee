import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { eq } from 'drizzle-orm';
import { users, userSettings } from '../src/schema/index';
import { cleanData, createTestDb, createTestPool } from './helpers';

let pool: pg.Pool;
let db: ReturnType<typeof createTestDb>;
let a: string;
let b: string;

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

async function seedTwoUsers() {
  const [ua] = await db
    .insert(users)
    .values({ email: 'alice@example.fr', name: 'Alice' })
    .returning();
  const [ub] = await db
    .insert(users)
    .values({ email: 'bruno@example.fr', name: 'Bruno' })
    .returning();
  a = ua!.id;
  b = ub!.id;
  await db.insert(userSettings).values({ userId: a, timezone: 'Europe/Paris', loadThreshold: 8 });
  await db
    .insert(userSettings)
    .values({ userId: b, timezone: 'America/Montreal', loadThreshold: 15, weekStart: 7 });
}

describe('isolation entre utilisateurs (CA8)', () => {
  it('CA8 · chacun ne retrouve que ses propres réglages via user_id', async () => {
    await seedTwoUsers();
    const rowsA = await db.select().from(userSettings).where(eq(userSettings.userId, a));
    const rowsB = await db.select().from(userSettings).where(eq(userSettings.userId, b));
    expect(rowsA).toHaveLength(1);
    expect(rowsB).toHaveLength(1);
    expect(rowsA[0]).toMatchObject({ userId: a, timezone: 'Europe/Paris', loadThreshold: 8 });
    expect(rowsB[0]).toMatchObject({
      userId: b,
      timezone: 'America/Montreal',
      loadThreshold: 15,
      weekStart: 7,
    });
  });

  it('CA8 · un utilisateur inconnu ne voit aucune donnée', async () => {
    await seedTwoUsers();
    const rows = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, '01900000-0000-7000-8000-0000000000aa'));
    expect(rows).toHaveLength(0);
  });

  it('CA8 · supprimer A laisse B (utilisateur et réglages) intact', async () => {
    await seedTwoUsers();
    await db.delete(users).where(eq(users.id, a));
    expect(await db.select().from(users).where(eq(users.id, a))).toHaveLength(0);
    expect(await db.select().from(userSettings).where(eq(userSettings.userId, a))).toHaveLength(0);
    const [ub] = await db.select().from(users).where(eq(users.id, b));
    const sb = await db.select().from(userSettings).where(eq(userSettings.userId, b));
    expect(ub).toMatchObject({ email: 'bruno@example.fr', name: 'Bruno' });
    expect(sb).toHaveLength(1);
    expect(sb[0]).toMatchObject({ timezone: 'America/Montreal', loadThreshold: 15, weekStart: 7 });
  });
});
