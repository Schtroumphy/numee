import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { eq } from 'drizzle-orm';
import { annualGoals, lifeDomains, users, userSettings } from '../src/schema/index';
import { cleanData, createTestDb, createTestPool, q } from './helpers';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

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

describe('identifiants et horodatages (CA3)', () => {
  it('CA3 · users : id UUID v7, created_at et updated_at renseignés', async () => {
    const [u] = await db.insert(users).values({ email: 'ids@example.fr' }).returning();
    expect(u?.id).toMatch(UUID_V7);
    expect(u?.createdAt).toBeInstanceOf(Date);
    expect(u?.updatedAt).toBeInstanceOf(Date);
  });

  it('CA3 · user_settings : id UUID v7, created_at renseigné', async () => {
    const [u] = await db.insert(users).values({ email: 'ids2@example.fr' }).returning();
    const [s] = await db.insert(userSettings).values({ userId: u!.id }).returning();
    expect(s?.id).toMatch(UUID_V7);
    expect(s?.id).not.toBe(u?.id);
    expect(s?.createdAt).toBeInstanceOf(Date);
  });

  it('CA3 · life_domains et annual_goals : id UUID v7, dates renseignées', async () => {
    const [u] = await db.insert(users).values({ email: 'ids3@example.fr' }).returning();
    const [d] = await db
      .insert(lifeDomains)
      .values({ userId: u!.id, name: 'Santé', position: 0 })
      .returning();
    const [g] = await db
      .insert(annualGoals)
      .values({ userId: u!.id, domainId: d!.id, year: 2026, title: 'Courir' })
      .returning();
    for (const row of [d, g]) {
      expect(row?.id).toMatch(UUID_V7);
      expect(row?.createdAt).toBeInstanceOf(Date);
      expect(row?.updatedAt).toBeInstanceOf(Date);
    }
    expect(d?.id).not.toBe(g?.id);
  });

  it('CA3 · users : updated_at augmente après UPDATE, created_at inchangé', async () => {
    const [u] = await db.insert(users).values({ email: 'upd@example.fr' }).returning();
    await new Promise((r) => setTimeout(r, 25));
    await db.update(users).set({ name: 'Nouveau nom' }).where(eq(users.id, u!.id));
    const [after] = await db.select().from(users).where(eq(users.id, u!.id));
    expect(after!.updatedAt.getTime()).toBeGreaterThan(u!.updatedAt.getTime());
    expect(after!.createdAt.getTime()).toBe(u!.createdAt.getTime());
  });

  it('CA3 · user_settings : updated_at augmente après UPDATE', async () => {
    const [u] = await db.insert(users).values({ email: 'upd2@example.fr' }).returning();
    const [s] = await db.insert(userSettings).values({ userId: u!.id }).returning();
    await new Promise((r) => setTimeout(r, 25));
    await db.update(userSettings).set({ loadThreshold: 10 }).where(eq(userSettings.id, s!.id));
    const [after] = await db.select().from(userSettings).where(eq(userSettings.id, s!.id));
    expect(after!.updatedAt.getTime()).toBeGreaterThan(s!.updatedAt.getTime());
  });

  it('CA3 · le trigger couvre aussi une mise à jour en SQL brut', async () => {
    const [u] = await db.insert(users).values({ email: 'raw@example.fr' }).returning();
    await new Promise((r) => setTimeout(r, 25));
    await pool.query('UPDATE users SET name = $1 WHERE id = $2', ['Brut', u!.id]);
    const rows = await q(pool, 'SELECT updated_at FROM users WHERE id = $1', [u!.id]);
    expect((rows[0]?.updated_at as Date).getTime()).toBeGreaterThan(u!.updatedAt.getTime());
  });
});
