import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { and, eq } from 'drizzle-orm';
import { annualGoals, lifeDomains, users, userSettings } from '../src/schema/index';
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

describe("isolation des tables de l'année (CA7, xt2.1)", () => {
  let domainA: string;
  let domainB: string;
  let goalA: string;
  let goalB: string;

  async function seedYear() {
    await seedTwoUsers();
    const [da] = await db
      .insert(lifeDomains)
      .values({ userId: a, name: 'Santé A', emoji: '🌿', position: 0 })
      .returning();
    const [dbb] = await db
      .insert(lifeDomains)
      .values({ userId: b, name: 'Santé B', emoji: '✈️', position: 0 })
      .returning();
    domainA = da!.id;
    domainB = dbb!.id;
    const [ga] = await db
      .insert(annualGoals)
      .values({ userId: a, domainId: domainA, year: 2026, title: 'Objectif A' })
      .returning();
    const [gb] = await db
      .insert(annualGoals)
      .values({ userId: b, domainId: domainB, year: 2026, title: 'Objectif B' })
      .returning();
    goalA = ga!.id;
    goalB = gb!.id;
  }

  it('CA7 · lecture : chacun ne retrouve que ses domaines et objectifs via user_id', async () => {
    await seedYear();
    const domains = await db.select().from(lifeDomains).where(eq(lifeDomains.userId, a));
    const goals = await db.select().from(annualGoals).where(eq(annualGoals.userId, a));
    expect(domains.map((d) => d.name)).toEqual(['Santé A']);
    expect(goals.map((g) => g.title)).toEqual(['Objectif A']);
    const unknown = '01900000-0000-7000-8000-0000000000aa';
    expect(await db.select().from(lifeDomains).where(eq(lifeDomains.userId, unknown))).toHaveLength(
      0,
    );
    expect(await db.select().from(annualGoals).where(eq(annualGoals.userId, unknown))).toHaveLength(
      0,
    );
  });

  it("CA7 · UPDATE filtré par user_id : l'id de B ne bouge pas quand A le vise", async () => {
    await seedYear();
    const d = await db
      .update(lifeDomains)
      .set({ name: 'Piraté' })
      .where(and(eq(lifeDomains.id, domainB), eq(lifeDomains.userId, a)))
      .returning();
    const g = await db
      .update(annualGoals)
      .set({ title: 'Piraté' })
      .where(and(eq(annualGoals.id, goalB), eq(annualGoals.userId, a)))
      .returning();
    expect(d).toHaveLength(0);
    expect(g).toHaveLength(0);
    const [rowD] = await db.select().from(lifeDomains).where(eq(lifeDomains.id, domainB));
    const [rowG] = await db.select().from(annualGoals).where(eq(annualGoals.id, goalB));
    expect(rowD?.name).toBe('Santé B');
    expect(rowG?.title).toBe('Objectif B');
  });

  it("CA7 · DELETE filtré par user_id : l'id de B ne disparaît pas quand A le vise", async () => {
    await seedYear();
    const g = await db
      .delete(annualGoals)
      .where(and(eq(annualGoals.id, goalB), eq(annualGoals.userId, a)))
      .returning();
    const d = await db
      .delete(lifeDomains)
      .where(and(eq(lifeDomains.id, domainB), eq(lifeDomains.userId, a)))
      .returning();
    expect(g).toHaveLength(0);
    expect(d).toHaveLength(0);
    expect(await db.select().from(annualGoals).where(eq(annualGoals.userId, b))).toHaveLength(1);
    expect(await db.select().from(lifeDomains).where(eq(lifeDomains.userId, b))).toHaveLength(1);
  });

  it('CA7 · rattacher un objectif de A au domaine de B est refusé par la base', async () => {
    await seedYear();
    await expect(
      db.insert(annualGoals).values({ userId: a, domainId: domainB, year: 2026, title: 'Intrus' }),
    ).rejects.toThrow();
    expect(await db.select().from(annualGoals)).toHaveLength(2);
  });

  it('CA7 · supprimer A (compte) emporte domaines et objectifs de A, laisse ceux de B', async () => {
    await seedYear();
    await db.delete(users).where(eq(users.id, a));
    expect(await db.select().from(lifeDomains).where(eq(lifeDomains.userId, a))).toHaveLength(0);
    expect(await db.select().from(annualGoals).where(eq(annualGoals.userId, a))).toHaveLength(0);
    const [d] = await db.select().from(lifeDomains).where(eq(lifeDomains.userId, b));
    const [g] = await db.select().from(annualGoals).where(eq(annualGoals.userId, b));
    expect(d).toMatchObject({ id: domainB, name: 'Santé B' });
    expect(g).toMatchObject({ id: goalB, title: 'Objectif B' });
    expect(goalA).toBeDefined();
  });
});
