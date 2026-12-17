import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InvalidImagePathError } from '../src/repositories/errors';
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

const goalsOf = (u: SeededUser) => createRepositories(ctx.db, u.id).annualGoals;

async function oneGoal(u: SeededUser) {
  const domain = await createRepositories(ctx.db, u.id).lifeDomains.create({ name: 'Santé' });
  return goalsOf(u).create({ year: 2027, domainId: domain.id, title: 'T' });
}

describe('CA4 · setImage / clearImage renvoient previousPath', () => {
  it('première image : previousPath null ; remplacement : ancien chemin', async () => {
    const g = await oneGoal(alice);
    const first = await goalsOf(alice).setImage(g.id, `${alice.id}/un.png`);
    expect(first?.previousPath).toBeNull();
    expect(first?.goal.imagePath).toBe(`${alice.id}/un.png`);
    const second = await goalsOf(alice).setImage(g.id, `${alice.id}/deux.png`);
    expect(second?.previousPath).toBe(`${alice.id}/un.png`);
    expect(second?.goal.imagePath).toBe(`${alice.id}/deux.png`);
  });

  it('clearImage : renvoie l’ancien chemin puis null (idempotent)', async () => {
    const g = await oneGoal(alice);
    await goalsOf(alice).setImage(g.id, `${alice.id}/un.png`);
    const cleared = await goalsOf(alice).clearImage(g.id);
    expect(cleared?.previousPath).toBe(`${alice.id}/un.png`);
    expect(cleared?.goal.imagePath).toBeNull();
    const again = await goalsOf(alice).clearImage(g.id);
    expect(again?.previousPath).toBeNull();
  });

  it('CA7 · objectif d’une autre utilisatrice : null, rien modifié', async () => {
    const g = await oneGoal(bob);
    expect(await goalsOf(alice).setImage(g.id, `${alice.id}/x.png`)).toBeNull();
    expect(await goalsOf(alice).clearImage(g.id)).toBeNull();
    expect((await goalsOf(bob).get(g.id))?.imagePath).toBeNull();
  });

  it('CA7 · chemin hors du préfixe <userId>/ ou traversée : refusé', async () => {
    const g = await oneGoal(alice);
    for (const bad of [`${bob.id}/x.png`, '../x.png', '/etc/passwd', `${alice.id}/../x.png`]) {
      await expect(goalsOf(alice).setImage(g.id, bad)).rejects.toBeInstanceOf(
        InvalidImagePathError,
      );
    }
    expect((await goalsOf(alice).get(g.id))?.imagePath).toBeNull();
  });
});

describe('CA1 · create avec progress', () => {
  it('progress fourni est écrit ; défaut 0', async () => {
    const domain = await createRepositories(ctx.db, alice.id).lifeDomains.create({ name: 'S' });
    const a = await goalsOf(alice).create({
      year: 2027,
      domainId: domain.id,
      title: 'A',
      progress: 40,
    });
    const b = await goalsOf(alice).create({ year: 2027, domainId: domain.id, title: 'B' });
    expect(a.progress).toBe(40);
    expect(b.progress).toBe(0);
  });
});
