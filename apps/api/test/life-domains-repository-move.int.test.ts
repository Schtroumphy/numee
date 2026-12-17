import { eq } from 'drizzle-orm';
import { annualGoals } from '@numee/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GoalDomainNotFoundError, LifeDomainInUseError } from '../src/repositories/errors';
import { createRepositories } from '../src/repositories/index';
import {
  createTestContext,
  resetData,
  seedUser,
  type SeededUser,
  type TestContext,
} from './helpers';

let ctx: TestContext;
let alice: SeededUser;
let bob: SeededUser;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await resetData(ctx.pool);
  await ctx.close();
});
beforeEach(async () => {
  await resetData(ctx.pool);
  alice = await seedUser(ctx.db, 'alice@example.test', 'Europe/Paris');
  bob = await seedUser(ctx.db, 'bob@example.test', 'America/Montreal');
});

const repos = (u: SeededUser) => createRepositories(ctx.db, u.id);

describe('CA7 · repository : delete(id, { moveGoalsTo })', () => {
  it('déplace les objectifs actifs et archivés puis supprime ; renvoie true', async () => {
    const a = await repos(alice).lifeDomains.create({ name: 'A' });
    const b = await repos(alice).lifeDomains.create({ name: 'B' });
    const active = await repos(alice).annualGoals.create({
      year: 2027,
      domainId: a.id,
      title: 'x',
    });
    const old = await repos(alice).annualGoals.create({ year: 2026, domainId: a.id, title: 'y' });
    await ctx.db.update(annualGoals).set({ status: 'archived' }).where(eq(annualGoals.id, old.id));
    expect(await repos(alice).lifeDomains.delete(a.id, { moveGoalsTo: b.id })).toBe(true);
    const rows = await ctx.db.select().from(annualGoals).where(eq(annualGoals.userId, alice.id));
    expect(rows.map((g) => g.id).sort()).toEqual([active.id, old.id].sort());
    expect(rows.every((g) => g.domainId === b.id)).toBe(true);
    expect((await repos(alice).lifeDomains.list()).map((d) => d.position)).toEqual([0]);
  });

  it('sans destination : LifeDomainInUseError, rien modifié (signature historique conservée)', async () => {
    const a = await repos(alice).lifeDomains.create({ name: 'A' });
    await repos(alice).lifeDomains.create({ name: 'B' });
    await repos(alice).annualGoals.create({ year: 2027, domainId: a.id, title: 'x' });
    await expect(repos(alice).lifeDomains.delete(a.id)).rejects.toBeInstanceOf(
      LifeDomainInUseError,
    );
    expect(await repos(alice).lifeDomains.list()).toHaveLength(2);
  });

  it("cible d'une autre utilisatrice : refusée (introuvable), rien déplacé", async () => {
    const a = await repos(alice).lifeDomains.create({ name: 'A' });
    await repos(alice).lifeDomains.create({ name: 'A2' });
    const foreign = await repos(bob).lifeDomains.create({ name: 'B' });
    await repos(alice).annualGoals.create({ year: 2027, domainId: a.id, title: 'x' });
    await expect(
      repos(alice).lifeDomains.delete(a.id, { moveGoalsTo: foreign.id }),
    ).rejects.toBeInstanceOf(GoalDomainNotFoundError);
    const rows = await ctx.db.select().from(annualGoals).where(eq(annualGoals.userId, alice.id));
    expect(rows.map((g) => g.domainId)).toEqual([a.id]);
    expect(await repos(bob).lifeDomains.list()).toHaveLength(1);
  });

  it("domaine d'une autre utilisatrice : false, rien modifié", async () => {
    const b = await repos(bob).lifeDomains.create({ name: 'B' });
    const a = await repos(alice).lifeDomains.create({ name: 'A' });
    expect(await repos(alice).lifeDomains.delete(b.id, { moveGoalsTo: a.id })).toBe(false);
    expect(await repos(bob).lifeDomains.list()).toHaveLength(1);
  });
});
