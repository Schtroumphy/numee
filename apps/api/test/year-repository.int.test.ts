import { eq } from 'drizzle-orm';
import { annualGoals, lifeDomains, type AnnualGoal, type LifeDomain } from '@numee/db';
import { DEFAULT_LIFE_DOMAINS } from '@numee/domain';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GoalDomainNotFoundError,
  InvalidImagePathError,
  InvalidReorderError,
  LifeDomainInUseError,
  RepositoryError,
} from '../src/repositories/errors';
import { createRepositories } from '../src/repositories/index';
import { DOMAINS_LOCK_NAMESPACE } from '../src/repositories/life-domains';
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
const domainsOf = (u: SeededUser) => repos(u).lifeDomains;
const goalsOf = (u: SeededUser) => repos(u).annualGoals;
const dbDomains = (userId: string) =>
  ctx.db.select().from(lifeDomains).where(eq(lifeDomains.userId, userId));
const dbGoals = (userId: string) =>
  ctx.db.select().from(annualGoals).where(eq(annualGoals.userId, userId));

/** Crée les domaines nommés pour l'utilisatrice et renvoie leurs lignes dans l'ordre. */
async function makeDomains(u: SeededUser, ...names: string[]) {
  const out = [];
  for (const name of names) out.push(await domainsOf(u).create({ name }));
  return out;
}

/** Erreur levée par une promesse (échoue si elle réussit). */
async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('La promesse aurait dû être rejetée.');
}

const pgCode = (error: unknown): string | undefined => {
  const e = error as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
};

describe('createRepositories (xt2.1)', () => {
  it('expose userSettings, lifeDomains et annualGoals', () => {
    const r = repos(alice);
    expect(Object.keys(r).sort()).toEqual(['annualGoals', 'lifeDomains', 'userSettings']);
  });

  it('CA7 · construction refusée sans utilisatrice', () => {
    for (const bad of [undefined, null, '']) {
      expect(() => createRepositories(ctx.db, bad as never)).toThrow();
    }
  });
});

describe('erreurs typées', () => {
  it('héritent de RepositoryError et portent code, messages français et champs', async () => {
    const [d] = await makeDomains(alice, 'Santé', 'Autre');
    await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });

    const inUse = await rejection(domainsOf(alice).delete(d!.id));
    expect(inUse).toBeInstanceOf(LifeDomainInUseError);
    expect(inUse).toBeInstanceOf(RepositoryError);
    expect(inUse).toBeInstanceOf(Error);
    expect(inUse).toMatchObject({
      code: 'life_domain_in_use',
      domainId: d!.id,
      goalCount: 1,
      message: 'Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer.',
    });

    const reorder = await rejection(domainsOf(alice).reorder([d!.id, d!.id]));
    expect(reorder).toBeInstanceOf(InvalidReorderError);
    expect(reorder).toMatchObject({
      code: 'invalid_reorder',
      reason: 'duplicate',
      message: 'Liste de domaines invalide pour le réordonnancement.',
    });

    const bobDomain = await domainsOf(bob).create({ name: 'B' });
    const notFound = await rejection(
      goalsOf(alice).create({ year: 2026, domainId: bobDomain.id, title: 'X' }),
    );
    expect(notFound).toBeInstanceOf(GoalDomainNotFoundError);
    expect(notFound).toMatchObject({
      code: 'goal_domain_not_found',
      domainId: bobDomain.id,
      message: 'Domaine introuvable.',
    });

    const goal = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Y' });
    const badImage = await rejection(goalsOf(alice).setImage(goal.id, '../x'));
    expect(badImage).toBeInstanceOf(InvalidImagePathError);
    expect(badImage).toMatchObject({
      code: 'invalid_image_path',
      message: "Chemin d'image invalide.",
    });
  });
});

describe('lifeDomains · création et lecture (CA1, CA2)', () => {
  it("CA1 · create : conservé, appartient à l'utilisatrice, emoji facultatif", async () => {
    const withEmoji = await domainsOf(alice).create({ name: 'Santé', emoji: '🌿' });
    const without = await domainsOf(alice).create({ name: 'Maison' });
    expect(withEmoji).toMatchObject({ userId: alice.id, name: 'Santé', emoji: '🌿', position: 0 });
    expect(without).toMatchObject({ userId: alice.id, name: 'Maison', emoji: null, position: 1 });
    expect(withEmoji.createdAt).toBeInstanceOf(Date);
    expect(await dbDomains(alice.id)).toHaveLength(2);
  });

  it("CA1 · create ignore un userId, un id ou une position passés dans l'entrée", async () => {
    const created = await domainsOf(alice).create({
      name: 'Santé',
      userId: bob.id,
      id: '01900000-0000-7000-8000-0000000000bb',
      position: 42,
    } as never);
    expect(created.userId).toBe(alice.id);
    expect(created.id).not.toBe('01900000-0000-7000-8000-0000000000bb');
    expect(created.position).toBe(0);
    expect(await dbDomains(bob.id)).toHaveLength(0);
  });

  it("CA1 · nom d'espaces seuls : l'erreur CHECK Postgres remonte telle quelle (23514), rien n'est écrit", async () => {
    const error = await rejection(domainsOf(alice).create({ name: '   ' }));
    expect(pgCode(error)).toBe('23514');
    expect(error).not.toBeInstanceOf(RepositoryError);
    expect(await dbDomains(alice.id)).toHaveLength(0);
  });

  it('CA1 · deux domaines de même nom coexistent', async () => {
    await makeDomains(alice, 'Santé', 'Santé');
    const list = await domainsOf(alice).list();
    expect(list.map((d) => d.name)).toEqual(['Santé', 'Santé']);
    expect(list[0]!.id).not.toBe(list[1]!.id);
  });

  it("CA2 · list : toujours dans l'ordre des positions, de façon stable", async () => {
    await makeDomains(alice, 'A', 'B', 'C', 'D');
    const first = (await domainsOf(alice).list()).map((d) => d.name);
    const second = (await domainsOf(alice).list()).map((d) => d.name);
    expect(first).toEqual(['A', 'B', 'C', 'D']);
    expect(second).toEqual(first);
    expect((await domainsOf(alice).list()).map((d) => d.position)).toEqual([0, 1, 2, 3]);
  });

  it('CA2 · list : liste vide pour une utilisatrice sans domaine', async () => {
    expect(await domainsOf(alice).list()).toEqual([]);
  });

  it('CA2 · list : à position égale, départage par date de création puis id (déterministe)', async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    await ctx.db.update(lifeDomains).set({ position: 0 }).where(eq(lifeDomains.userId, alice.id));
    const names = (await domainsOf(alice).list()).map((d) => d.name);
    expect(names).toEqual(['A', 'B', 'C']);
    expect([a!.id, b!.id, c!.id]).toHaveLength(3);
  });

  it('get : renvoie le domaine, null pour un id inconnu', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    expect(await domainsOf(alice).get(d!.id)).toMatchObject({ id: d!.id, name: 'Santé' });
    expect(await domainsOf(alice).get('01900000-0000-7000-8000-0000000000aa')).toBeNull();
  });
});

describe('lifeDomains · update', () => {
  it('modifie nom et emoji ; emoji null le retire', async () => {
    const d = await domainsOf(alice).create({ name: 'Santé', emoji: '🌿' });
    const renamed = await domainsOf(alice).update(d.id, { name: 'Bien-être' });
    expect(renamed).toMatchObject({ name: 'Bien-être', emoji: '🌿' });
    const cleared = await domainsOf(alice).update(d.id, { emoji: null });
    expect(cleared).toMatchObject({ name: 'Bien-être', emoji: null });
  });

  it('patch vide : renvoie le domaine inchangé ; id inconnu : null', async () => {
    const d = await domainsOf(alice).create({ name: 'Santé' });
    expect(await domainsOf(alice).update(d.id, {})).toMatchObject({ id: d.id, name: 'Santé' });
    expect(
      await domainsOf(alice).update('01900000-0000-7000-8000-0000000000aa', { name: 'X' }),
    ).toBeNull();
  });

  it('ignore userId, id, position et dates (liste blanche)', async () => {
    const [a, b] = await makeDomains(alice, 'A', 'B');
    const updated = await domainsOf(alice).update(a!.id, {
      name: 'A2',
      userId: bob.id,
      id: b!.id,
      position: 9,
      createdAt: new Date(0),
    } as never);
    expect(updated).toMatchObject({ id: a!.id, userId: alice.id, name: 'A2', position: 0 });
    expect(updated!.createdAt.getTime()).toBe(a!.createdAt.getTime());
    expect(await dbDomains(bob.id)).toHaveLength(0);
    expect((await domainsOf(alice).get(b!.id))?.name).toBe('B');
  });

  it("nom d'espaces seuls : CHECK Postgres (23514), domaine inchangé", async () => {
    const d = await domainsOf(alice).create({ name: 'Santé' });
    const error = await rejection(domainsOf(alice).update(d.id, { name: '  ' }));
    expect(pgCode(error)).toBe('23514');
    expect((await domainsOf(alice).get(d.id))?.name).toBe('Santé');
  });

  it('updated_at avance après modification (trigger)', async () => {
    const d = await domainsOf(alice).create({ name: 'Santé' });
    await new Promise((r) => setTimeout(r, 25));
    const after = await domainsOf(alice).update(d.id, { name: 'Autre' });
    expect(after!.updatedAt.getTime()).toBeGreaterThan(d.updatedAt.getTime());
  });
});

describe('lifeDomains · reorder (CA2)', () => {
  it("CA2 · la nouvelle séquence est relue à l'identique, positions denses 0..n-1", async () => {
    const [a, b, c, d] = await makeDomains(alice, 'A', 'B', 'C', 'D');
    const order = [c!.id, a!.id, d!.id, b!.id];
    const returned = await domainsOf(alice).reorder(order);
    expect(returned.map((x) => x.id)).toEqual(order);
    expect(returned.map((x) => x.position)).toEqual([0, 1, 2, 3]);
    const reread = await domainsOf(alice).list();
    expect(reread.map((x) => x.id)).toEqual(order);
    expect(reread.map((x) => x.position)).toEqual([0, 1, 2, 3]);
    expect(new Set(reread.map((x) => x.position)).size).toBe(4);
  });

  it("CA2 · réordonner dans l'ordre actuel ne change rien ; une seule entrée fonctionne", async () => {
    const [a, b] = await makeDomains(alice, 'A', 'B');
    expect((await domainsOf(alice).reorder([a!.id, b!.id])).map((x) => x.id)).toEqual([
      a!.id,
      b!.id,
    ]);
    const solo = await domainsOf(bob).create({ name: 'Seul' });
    expect((await domainsOf(bob).reorder([solo.id])).map((x) => x.position)).toEqual([0]);
  });

  it("CA2 · liste vide acceptée seulement si l'utilisatrice n'a aucun domaine", async () => {
    expect(await domainsOf(alice).reorder([])).toEqual([]);
    const [a] = await makeDomains(bob, 'A');
    const error = await rejection(domainsOf(bob).reorder([]));
    expect(error).toBeInstanceOf(InvalidReorderError);
    expect((error as InvalidReorderError).reason).toBe('missing');
    expect((await domainsOf(bob).list()).map((x) => x.id)).toEqual([a!.id]);
  });

  it('CA2 · create après un réordonnancement ajoute en fin', async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    await domainsOf(alice).reorder([c!.id, b!.id, a!.id]);
    const d = await domainsOf(alice).create({ name: 'D' });
    expect(d.position).toBe(3);
    expect((await domainsOf(alice).list()).map((x) => x.name)).toEqual(['C', 'B', 'A', 'D']);
  });

  it("CA2 · doublon : InvalidReorderError(duplicate), rien n'est modifié", async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    const error = await rejection(domainsOf(alice).reorder([c!.id, a!.id, a!.id, b!.id]));
    expect(error).toBeInstanceOf(InvalidReorderError);
    expect((error as InvalidReorderError).reason).toBe('duplicate');
    expect((await domainsOf(alice).list()).map((x) => x.id)).toEqual([a!.id, b!.id, c!.id]);
  });

  it("CA2 · id manquant : InvalidReorderError(missing), rien n'est modifié", async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    const error = await rejection(domainsOf(alice).reorder([c!.id, a!.id]));
    expect(error).toBeInstanceOf(InvalidReorderError);
    expect((error as InvalidReorderError).reason).toBe('missing');
    expect((await domainsOf(alice).list()).map((x) => x.id)).toEqual([a!.id, b!.id, c!.id]);
  });

  it("CA2 · id inconnu : InvalidReorderError(unknown), rien n'est modifié", async () => {
    const [a, b] = await makeDomains(alice, 'A', 'B');
    const error = await rejection(
      domainsOf(alice).reorder([b!.id, a!.id, '01900000-0000-7000-8000-0000000000aa']),
    );
    expect(error).toBeInstanceOf(InvalidReorderError);
    expect((error as InvalidReorderError).reason).toBe('unknown');
    expect((await domainsOf(alice).list()).map((x) => x.id)).toEqual([a!.id, b!.id]);
  });

  it("CA7 · id d'une autre utilisatrice : unknown, positions des deux utilisatrices inchangées", async () => {
    const [a1, a2] = await makeDomains(alice, 'A1', 'A2');
    const [b1, b2] = await makeDomains(bob, 'B1', 'B2');
    const error = await rejection(domainsOf(alice).reorder([a2!.id, a1!.id, b1!.id]));
    expect(error).toBeInstanceOf(InvalidReorderError);
    expect((error as InvalidReorderError).reason).toBe('unknown');
    expect((await domainsOf(alice).list()).map((x) => x.id)).toEqual([a1!.id, a2!.id]);
    expect((await domainsOf(bob).list()).map((x) => [x.id, x.position])).toEqual([
      [b1!.id, 0],
      [b2!.id, 1],
    ]);
  });

  it("CA7 · remplacer un id par celui d'une autre utilisatrice : unknown (ou missing), jamais accepté", async () => {
    const [a1, a2] = await makeDomains(alice, 'A1', 'A2');
    const [b1] = await makeDomains(bob, 'B1');
    const error = await rejection(domainsOf(alice).reorder([a1!.id, b1!.id]));
    expect(error).toBeInstanceOf(InvalidReorderError);
    expect(['unknown', 'missing']).toContain((error as InvalidReorderError).reason);
    expect((await domainsOf(alice).list()).map((x) => x.id)).toEqual([a1!.id, a2!.id]);
    expect((await domainsOf(bob).get(b1!.id))?.position).toBe(0);
  });

  it('CA2 · atomique : réordonnancements successifs sans doublon de position', async () => {
    const created = await makeDomains(alice, 'A', 'B', 'C', 'D', 'E');
    const ids = created.map((d) => d.id);
    for (const order of [[...ids].reverse(), [ids[2]!, ids[0]!, ids[4]!, ids[1]!, ids[3]!], ids]) {
      await domainsOf(alice).reorder(order);
      const positions = (await dbDomains(alice.id)).map((d) => d.position).sort((x, y) => x - y);
      expect(positions).toEqual([0, 1, 2, 3, 4]);
    }
  });
});

describe('lifeDomains · delete (CA6)', () => {
  it("CA6 · sans objectif : supprimé (true), positions retassées 0..n-1 dans l'ordre", async () => {
    const [a, b, c, d] = await makeDomains(alice, 'A', 'B', 'C', 'D');
    expect(await domainsOf(alice).delete(b!.id)).toBe(true);
    const list = await domainsOf(alice).list();
    expect(list.map((x) => [x.id, x.position])).toEqual([
      [a!.id, 0],
      [c!.id, 1],
      [d!.id, 2],
    ]);
    expect(await domainsOf(alice).get(b!.id)).toBeNull();
  });

  it('CA6 · supprimer le premier ou le dernier retasse aussi', async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    await domainsOf(alice).delete(a!.id);
    expect((await domainsOf(alice).list()).map((x) => x.position)).toEqual([0, 1]);
    await domainsOf(alice).delete(c!.id);
    expect((await domainsOf(alice).list()).map((x) => [x.id, x.position])).toEqual([[b!.id, 0]]);
  });

  it('CA6 · id inconnu : false', async () => {
    expect(await domainsOf(alice).delete('01900000-0000-7000-8000-0000000000aa')).toBe(false);
  });

  it('CA6 · objectif actif : LifeDomainInUseError avec goalCount, tout est inchangé', async () => {
    const [a, b] = await makeDomains(alice, 'A', 'B');
    const goal = await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: 'T' });
    const error = await rejection(domainsOf(alice).delete(a!.id));
    expect(error).toBeInstanceOf(LifeDomainInUseError);
    expect(error).toMatchObject({ domainId: a!.id, goalCount: 1 });
    expect((await domainsOf(alice).list()).map((x) => [x.id, x.position])).toEqual([
      [a!.id, 0],
      [b!.id, 1],
    ]);
    expect(await goalsOf(alice).get(goal.id)).toMatchObject({ domainId: a!.id, status: 'active' });
  });

  it('CA6 · objectif archivé : refus aussi', async () => {
    const [a] = await makeDomains(alice, 'A', 'B');
    const goal = await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: 'T' });
    await goalsOf(alice).archive(goal.id);
    const error = await rejection(domainsOf(alice).delete(a!.id));
    expect(error).toBeInstanceOf(LifeDomainInUseError);
    expect((error as LifeDomainInUseError).goalCount).toBe(1);
    expect(await domainsOf(alice).get(a!.id)).not.toBeNull();
    expect(await goalsOf(alice).get(goal.id)).not.toBeNull();
  });

  it('CA6 · goalCount compte actifs, archivés et toutes années', async () => {
    const [a] = await makeDomains(alice, 'A', 'B');
    const g1 = await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: '1' });
    await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: '2' });
    await goalsOf(alice).create({ year: 2027, domainId: a!.id, title: '3' });
    await goalsOf(alice).archive(g1.id);
    const error = await rejection(domainsOf(alice).delete(a!.id));
    expect((error as LifeDomainInUseError).goalCount).toBe(3);
  });

  it("CA6 · les objectifs d'une autre utilisatrice ne comptent pas, et les siens se règlent d'abord", async () => {
    const [a] = await makeDomains(alice, 'A');
    const [b] = await makeDomains(bob, 'B');
    await goalsOf(bob).create({ year: 2026, domainId: b!.id, title: 'Bob' });
    expect(await domainsOf(alice).delete(a!.id)).toBe(true);
  });

  it("CA6 · une fois les objectifs supprimés, le domaine peut l'être", async () => {
    const [a] = await makeDomains(alice, 'A');
    const goal = await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: 'T' });
    await rejection(domainsOf(alice).delete(a!.id));
    expect(await goalsOf(alice).delete(goal.id)).toBe(true);
    expect(await domainsOf(alice).delete(a!.id)).toBe(true);
  });

  it("CA6 · le refus ne retasse rien (les positions restent celles d'avant)", async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    await domainsOf(alice).reorder([c!.id, a!.id, b!.id]);
    await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: 'T' });
    await rejection(domainsOf(alice).delete(a!.id));
    expect((await domainsOf(alice).list()).map((x) => x.id)).toEqual([c!.id, a!.id, b!.id]);
  });
});

describe('lifeDomains · createDefaults (CA1)', () => {
  it("crée les 6 domaines par défaut dans l'ordre, positions 0..5", async () => {
    const created = await domainsOf(alice).createDefaults();
    expect(created.map((d) => ({ name: d.name, emoji: d.emoji }))).toEqual(
      DEFAULT_LIFE_DOMAINS.map((d) => ({ name: d.name, emoji: d.emoji })),
    );
    expect(created.map((d) => d.position)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(created.every((d) => d.userId === alice.id)).toBe(true);
    expect(created.map((d) => d.name)).toEqual([
      'Santé',
      'Voyages',
      'Carrière',
      'Finances',
      'Maison',
      'Relations',
    ]);
  });

  it('un second appel ne crée aucun doublon', async () => {
    await domainsOf(alice).createDefaults();
    const again = await domainsOf(alice).createDefaults();
    expect(again).toHaveLength(6);
    expect(await dbDomains(alice.id)).toHaveLength(6);
  });

  it("no-op si l'utilisatrice a déjà un domaine : renvoie la liste existante", async () => {
    const [mine] = await makeDomains(alice, 'Le mien');
    const result = await domainsOf(alice).createDefaults();
    expect(result.map((d) => d.id)).toEqual([mine!.id]);
    expect(await dbDomains(alice.id)).toHaveLength(1);
  });

  it("CA7 · n'affecte pas l'autre utilisatrice", async () => {
    await domainsOf(alice).createDefaults();
    expect(await dbDomains(bob.id)).toHaveLength(0);
    await makeDomains(bob, 'Seul');
    await domainsOf(alice).createDefaults();
    expect(await dbDomains(bob.id)).toHaveLength(1);
  });
});

describe('lifeDomains · isolation entre A et B (CA7)', () => {
  it('list : chacune ne voit que les siens', async () => {
    await makeDomains(alice, 'A1', 'A2');
    await makeDomains(bob, 'B1');
    expect((await domainsOf(alice).list()).map((d) => d.name)).toEqual(['A1', 'A2']);
    expect((await domainsOf(bob).list()).map((d) => d.name)).toEqual(['B1']);
    expect(await domainsOf(alice).list()).toSatisfy((l: { userId: string }[]) =>
      l.every((d) => d.userId === alice.id),
    );
  });

  it("get : l'id de B donne null pour A", async () => {
    const [b] = await makeDomains(bob, 'B1');
    expect(await domainsOf(alice).get(b!.id)).toBeNull();
    expect(await domainsOf(bob).get(b!.id)).not.toBeNull();
  });

  it("update : l'id de B donne null pour A, B inchangée", async () => {
    const b = await domainsOf(bob).create({ name: 'B1', emoji: '✈️' });
    expect(await domainsOf(alice).update(b.id, { name: 'Piraté', emoji: null })).toBeNull();
    const row = await domainsOf(bob).get(b.id);
    expect(row).toMatchObject({ name: 'B1', emoji: '✈️' });
  });

  it("update : un patch vide sur l'id de B donne aussi null", async () => {
    const b = await domainsOf(bob).create({ name: 'B1' });
    expect(await domainsOf(alice).update(b.id, {})).toBeNull();
  });

  it("delete : l'id de B donne false pour A, B inchangée", async () => {
    const [b1, b2] = await makeDomains(bob, 'B1', 'B2');
    await makeDomains(alice, 'A1');
    expect(await domainsOf(alice).delete(b1!.id)).toBe(false);
    expect((await domainsOf(bob).list()).map((d) => [d.id, d.position])).toEqual([
      [b1!.id, 0],
      [b2!.id, 1],
    ]);
  });

  it("delete : le retassement d'A ne touche pas les positions de B", async () => {
    const [a1] = await makeDomains(alice, 'A1', 'A2');
    const [b1, b2, b3] = await makeDomains(bob, 'B1', 'B2', 'B3');
    await domainsOf(alice).delete(a1!.id);
    expect((await domainsOf(bob).list()).map((d) => [d.id, d.position])).toEqual([
      [b1!.id, 0],
      [b2!.id, 1],
      [b3!.id, 2],
    ]);
  });

  it("create : n'influence pas la position de B (positions propres à chacune)", async () => {
    await makeDomains(alice, 'A1', 'A2', 'A3');
    const b = await domainsOf(bob).create({ name: 'B1' });
    expect(b.position).toBe(0);
  });

  it('createDefaults : agit pour A seulement (déjà couvert), même quand B a des domaines', async () => {
    await makeDomains(bob, 'B1');
    const result = await domainsOf(alice).createDefaults();
    expect(result).toHaveLength(6);
    expect((await domainsOf(bob).list()).map((d) => d.name)).toEqual(['B1']);
  });
});

describe('annualGoals · create et défauts (CA3)', () => {
  it('CA3 · progress 0, status active, description et image null', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Courir un semi' });
    expect(g).toMatchObject({
      userId: alice.id,
      year: 2026,
      domainId: d!.id,
      title: 'Courir un semi',
      progress: 0,
      status: 'active',
      description: null,
      imagePath: null,
    });
    expect(g.createdAt).toBeInstanceOf(Date);
  });

  it('CA3 · description fournie conservée', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({
      year: 2026,
      domainId: d!.id,
      title: 'T',
      description: 'Détail',
    });
    expect(g.description).toBe('Détail');
  });

  it('CA3 · ignore status, imagePath, userId passés à la création (progress est conservé)', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({
      year: 2026,
      domainId: d!.id,
      title: 'T',
      progress: 80,
      status: 'archived',
      imagePath: 'u/x.png',
      userId: bob.id,
    } as never);
    expect(g).toMatchObject({ userId: alice.id, progress: 80, status: 'active', imagePath: null });
    expect(await dbGoals(bob.id)).toHaveLength(0);
  });

  it('CA3 · plusieurs objectifs dans le même couple année + domaine', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Un' });
    await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Deux' });
    expect(await goalsOf(alice).listByYear(2026)).toHaveLength(2);
  });

  it("CA3 · titre d'espaces seuls : CHECK Postgres (23514), rien d'écrit", async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const error = await rejection(
      goalsOf(alice).create({ year: 2026, domainId: d!.id, title: '  ' }),
    );
    expect(pgCode(error)).toBe('23514');
    expect(await dbGoals(alice.id)).toHaveLength(0);
  });

  it('CA3 · année hors bornes : CHECK Postgres (23514)', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    for (const year of [1999, 2101]) {
      const error = await rejection(goalsOf(alice).create({ year, domainId: d!.id, title: 'T' }));
      expect(pgCode(error)).toBe('23514');
    }
    expect(await dbGoals(alice.id)).toHaveLength(0);
  });

  it('CA3 · domaine inexistant : GoalDomainNotFoundError', async () => {
    const error = await rejection(
      goalsOf(alice).create({
        year: 2026,
        domainId: '01900000-0000-7000-8000-0000000000aa',
        title: 'T',
      }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
  });
});

describe('annualGoals · listByYear (CA5)', () => {
  it("CA5 · exclut l'archivé par défaut, l'inclut avec includeArchived", async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const actif = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Actif' });
    const archive = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Archivé' });
    await goalsOf(alice).archive(archive.id);
    expect((await goalsOf(alice).listByYear(2026)).map((g) => g.id)).toEqual([actif.id]);
    expect(
      (await goalsOf(alice).listByYear(2026, { includeArchived: false })).map((g) => g.id),
    ).toEqual([actif.id]);
    const all = await goalsOf(alice).listByYear(2026, { includeArchived: true });
    expect(all.map((g) => g.id).sort()).toEqual([actif.id, archive.id].sort());
  });

  it('filtre par année', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    await goalsOf(alice).create({ year: 2025, domainId: d!.id, title: '2025' });
    const g26 = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: '2026' });
    expect((await goalsOf(alice).listByYear(2026)).map((g) => g.id)).toEqual([g26.id]);
    expect(await goalsOf(alice).listByYear(2030)).toEqual([]);
  });

  it('tri par position du domaine, puis date de création', async () => {
    const [a, b, c] = await makeDomains(alice, 'A', 'B', 'C');
    const gc = await goalsOf(alice).create({ year: 2026, domainId: c!.id, title: 'sur C' });
    const ga1 = await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: 'sur A 1' });
    const gb = await goalsOf(alice).create({ year: 2026, domainId: b!.id, title: 'sur B' });
    const ga2 = await goalsOf(alice).create({ year: 2026, domainId: a!.id, title: 'sur A 2' });
    expect((await goalsOf(alice).listByYear(2026)).map((g) => g.id)).toEqual([
      ga1.id,
      ga2.id,
      gb.id,
      gc.id,
    ]);
    await domainsOf(alice).reorder([c!.id, b!.id, a!.id]);
    expect((await goalsOf(alice).listByYear(2026)).map((g) => g.id)).toEqual([
      gc.id,
      gb.id,
      ga1.id,
      ga2.id,
    ]);
  });
});

describe('annualGoals · update (CA4)', () => {
  it('CA4 · progression 0, 50 et 100 acceptées', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    for (const progress of [50, 100, 0]) {
      expect((await goalsOf(alice).update(g.id, { progress }))?.progress).toBe(progress);
    }
  });

  it('CA4 · progression -1 et 101 : CHECK Postgres (23514), valeur inchangée', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    await goalsOf(alice).update(g.id, { progress: 40 });
    for (const progress of [-1, 101]) {
      const error = await rejection(goalsOf(alice).update(g.id, { progress }));
      expect(pgCode(error)).toBe('23514');
    }
    expect((await goalsOf(alice).get(g.id))?.progress).toBe(40);
  });

  it('modifie titre, description, année et domaine (liste blanche)', async () => {
    const [d1, d2] = await makeDomains(alice, 'D1', 'D2');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d1!.id, title: 'T' });
    const updated = await goalsOf(alice).update(g.id, {
      title: 'Nouveau',
      description: 'Desc',
      year: 2027,
      domainId: d2!.id,
    });
    expect(updated).toMatchObject({
      id: g.id,
      title: 'Nouveau',
      description: 'Desc',
      year: 2027,
      domainId: d2!.id,
    });
    const cleared = await goalsOf(alice).update(g.id, { description: null });
    expect(cleared?.description).toBeNull();
  });

  it('ignore id, userId, status, imagePath et dates', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    const other = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'Autre' });
    const updated = await goalsOf(alice).update(g.id, {
      title: 'T2',
      id: other.id,
      userId: bob.id,
      status: 'archived',
      imagePath: 'u/x.png',
      createdAt: new Date(0),
    } as never);
    expect(updated).toMatchObject({
      id: g.id,
      userId: alice.id,
      title: 'T2',
      status: 'active',
      imagePath: null,
    });
    expect(updated!.createdAt.getTime()).toBe(g.createdAt.getTime());
    expect((await goalsOf(alice).get(other.id))?.title).toBe('Autre');
  });

  it("patch vide : renvoie l'objectif inchangé ; id inconnu : null", async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    expect(await goalsOf(alice).update(g.id, {})).toMatchObject({ id: g.id, title: 'T' });
    expect(
      await goalsOf(alice).update('01900000-0000-7000-8000-0000000000aa', { title: 'X' }),
    ).toBeNull();
  });

  it('domainId inexistant : GoalDomainNotFoundError, objectif inchangé', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    const error = await rejection(
      goalsOf(alice).update(g.id, {
        title: 'Changé',
        domainId: '01900000-0000-7000-8000-0000000000aa',
      }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
    expect(await goalsOf(alice).get(g.id)).toMatchObject({ title: 'T', domainId: d!.id });
  });

  it('updated_at avance après modification', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    await new Promise((r) => setTimeout(r, 25));
    const after = await goalsOf(alice).update(g.id, { progress: 10 });
    expect(after!.updatedAt.getTime()).toBeGreaterThan(g.updatedAt.getTime());
  });
});

describe('annualGoals · archive et unarchive (CA5)', () => {
  it('CA5 · archive puis unarchive : domaine et année conservés, objectif en base', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2027, domainId: d!.id, title: 'T' });
    const archived = await goalsOf(alice).archive(g.id);
    expect(archived).toMatchObject({ status: 'archived', domainId: d!.id, year: 2027, title: 'T' });
    expect(await dbGoals(alice.id)).toHaveLength(1);
    const back = await goalsOf(alice).unarchive(g.id);
    expect(back).toMatchObject({ status: 'active', domainId: d!.id, year: 2027 });
  });

  it('CA5 · archive est idempotent', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    await goalsOf(alice).archive(g.id);
    expect((await goalsOf(alice).archive(g.id))?.status).toBe('archived');
  });

  it('CA5 · archive conserve progression, description et image', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({
      year: 2026,
      domainId: d!.id,
      title: 'T',
      description: 'D',
    });
    await goalsOf(alice).update(g.id, { progress: 60 });
    await goalsOf(alice).setImage(g.id, `${alice.id}/g.png`);
    const archived = await goalsOf(alice).archive(g.id);
    expect(archived).toMatchObject({
      progress: 60,
      description: 'D',
      imagePath: `${alice.id}/g.png`,
    });
  });

  it('CA5 · id inconnu : null', async () => {
    const unknown = '01900000-0000-7000-8000-0000000000aa';
    expect(await goalsOf(alice).archive(unknown)).toBeNull();
    expect(await goalsOf(alice).unarchive(unknown)).toBeNull();
  });
});

describe('annualGoals · images (CA8)', () => {
  async function oneGoal() {
    const [d] = await makeDomains(alice, 'Santé');
    return goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
  }

  it('CA8 · setImage conserve le chemin relatif seul', async () => {
    const g = await oneGoal();
    const updated = await goalsOf(alice).setImage(g.id, `${alice.id}/g.png`);
    expect(updated?.goal.imagePath).toBe(`${alice.id}/g.png`);
    expect((await goalsOf(alice).get(g.id))?.imagePath).toBe(`${alice.id}/g.png`);
  });

  it.each(['../x', 'a b', 'é.png', 'a'.repeat(300), 'a\0b', 'a/../b', 'a\\b', '%2e%2e/x'])(
    'CA8 · setImage refuse %j sous le dossier de la propriétaire (grammaire), valeur inchangée',
    async (suffix) => {
      const g = await oneGoal();
      await goalsOf(alice).setImage(g.id, `${alice.id}/ok.png`);
      const error = await rejection(goalsOf(alice).setImage(g.id, `${alice.id}/${suffix}`));
      expect(error).toBeInstanceOf(InvalidImagePathError);
      expect((await goalsOf(alice).get(g.id))?.imagePath).toBe(`${alice.id}/ok.png`);
    },
  );

  it.each([
    ['dossier seul', (id: string) => `${id}/`],
    ['double barre', (id: string) => `${id}//x`],
  ])('CA8 · setImage refuse %s sous le dossier de la propriétaire', async (_label, build) => {
    const g = await oneGoal();
    const error = await rejection(goalsOf(alice).setImage(g.id, build(alice.id)));
    expect(error).toBeInstanceOf(InvalidImagePathError);
    expect((await goalsOf(alice).get(g.id))?.imagePath).toBeNull();
  });

  it.each(['../x', '/abs', 'C:\\x', 'C:/x', 'a b', 'x.png', `${'a'.repeat(300)}`])(
    'CA8 · setImage refuse %j (sans le préfixe du dossier de la propriétaire)',
    async (bad) => {
      const g = await oneGoal();
      const error = await rejection(goalsOf(alice).setImage(g.id, bad));
      expect(error).toBeInstanceOf(InvalidImagePathError);
    },
  );

  it("CA8 · setImage remplace l'image précédente", async () => {
    const g = await oneGoal();
    await goalsOf(alice).setImage(g.id, `${alice.id}/un.png`);
    expect((await goalsOf(alice).setImage(g.id, `${alice.id}/deux.png`))?.goal.imagePath).toBe(
      `${alice.id}/deux.png`,
    );
  });

  it('CA8 · clearImage remet null, sans référence résiduelle', async () => {
    const g = await oneGoal();
    await goalsOf(alice).setImage(g.id, `${alice.id}/g.png`);
    const cleared = await goalsOf(alice).clearImage(g.id);
    expect(cleared?.goal.imagePath).toBeNull();
    expect((await dbGoals(alice.id))[0]?.imagePath).toBeNull();
  });

  it('CA8 · clearImage sans image : idempotent', async () => {
    const g = await oneGoal();
    expect((await goalsOf(alice).clearImage(g.id))?.goal.imagePath).toBeNull();
  });

  it("CA8 · supprimer l'objectif ne laisse aucune référence", async () => {
    const g = await oneGoal();
    await goalsOf(alice).setImage(g.id, `${alice.id}/g.png`);
    expect(await goalsOf(alice).delete(g.id)).toBe(true);
    expect(await dbGoals(alice.id)).toHaveLength(0);
    expect(await goalsOf(alice).get(g.id)).toBeNull();
  });

  it('CA8 · aucun effet disque : le repository ne crée ni ne supprime de fichier (chemin sans fichier accepté)', async () => {
    const g = await oneGoal();
    expect(
      (await goalsOf(alice).setImage(g.id, `${alice.id}/inexistant/fichier.png`))?.goal.imagePath,
    ).toBe(`${alice.id}/inexistant/fichier.png`);
  });

  it('CA8 · id inconnu : null pour clearImage et setImage avec chemin valide', async () => {
    const unknown = '01900000-0000-7000-8000-0000000000aa';
    expect(await goalsOf(alice).setImage(unknown, `${alice.id}/g.png`)).toBeNull();
    expect(await goalsOf(alice).clearImage(unknown)).toBeNull();
  });
});

describe('annualGoals · get et delete', () => {
  it("get : renvoie l'objectif ; null si inconnu", async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    expect(await goalsOf(alice).get(g.id)).toMatchObject({ id: g.id });
    expect(await goalsOf(alice).get('01900000-0000-7000-8000-0000000000aa')).toBeNull();
  });

  it('get : renvoie aussi un objectif archivé', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    await goalsOf(alice).archive(g.id);
    expect((await goalsOf(alice).get(g.id))?.status).toBe('archived');
  });

  it('delete : true puis false, le domaine reste', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    expect(await goalsOf(alice).delete(g.id)).toBe(true);
    expect(await goalsOf(alice).delete(g.id)).toBe(false);
    expect(await domainsOf(alice).get(d!.id)).not.toBeNull();
  });
});

describe('annualGoals · isolation entre A et B (CA7)', () => {
  let bobDomain: LifeDomain;
  let aliceDomain: LifeDomain;
  let bobGoal: AnnualGoal;
  let aliceGoal: AnnualGoal;

  beforeEach(async () => {
    aliceDomain = await domainsOf(alice).create({ name: 'Santé A' });
    bobDomain = await domainsOf(bob).create({ name: 'Santé B' });
    aliceGoal = await goalsOf(alice).create({
      year: 2026,
      domainId: aliceDomain.id,
      title: 'Obj A',
    });
    bobGoal = await goalsOf(bob).create({
      year: 2026,
      domainId: bobDomain.id,
      title: 'Obj B',
      description: 'Privé',
    });
    await goalsOf(bob).setImage(bobGoal.id, `${bob.id}/secret.png`);
  });

  const bobUnchanged = async () => {
    const row = await goalsOf(bob).get(bobGoal.id);
    expect(row).toMatchObject({
      id: bobGoal.id,
      userId: bob.id,
      title: 'Obj B',
      description: 'Privé',
      progress: 0,
      status: 'active',
      imagePath: `${bob.id}/secret.png`,
      domainId: bobDomain.id,
      year: 2026,
    });
    expect(row!.updatedAt.getTime()).toBe(
      (await goalsOf(bob).get(bobGoal.id))!.updatedAt.getTime(),
    );
  };

  it('listByYear : chacune ne voit que les siens, y compris avec includeArchived', async () => {
    await goalsOf(bob).archive(bobGoal.id);
    const a = await goalsOf(alice).listByYear(2026, { includeArchived: true });
    const b = await goalsOf(bob).listByYear(2026, { includeArchived: true });
    expect(a.map((g) => g.id)).toEqual([aliceGoal.id]);
    expect(b.map((g) => g.id)).toEqual([bobGoal.id]);
  });

  it("get : l'id de B donne null pour A", async () => {
    expect(await goalsOf(alice).get(bobGoal.id)).toBeNull();
  });

  it("update : l'id de B donne null pour A, B inchangé", async () => {
    expect(
      await goalsOf(alice).update(bobGoal.id, { title: 'Piraté', progress: 99, description: null }),
    ).toBeNull();
    await bobUnchanged();
  });

  it("update : un patch vide sur l'id de B donne aussi null", async () => {
    expect(await goalsOf(alice).update(bobGoal.id, {})).toBeNull();
  });

  it("update : domainId d'une autre utilisatrice : GoalDomainNotFoundError, rien d'écrit", async () => {
    const error = await rejection(
      goalsOf(alice).update(aliceGoal.id, { title: 'Changé', domainId: bobDomain.id }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
    expect(await goalsOf(alice).get(aliceGoal.id)).toMatchObject({
      title: 'Obj A',
      domainId: aliceDomain.id,
    });
    await bobUnchanged();
  });

  it("create : domaine de B : GoalDomainNotFoundError, rien d'écrit", async () => {
    const error = await rejection(
      goalsOf(alice).create({ year: 2026, domainId: bobDomain.id, title: 'Intrus' }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
    expect((error as GoalDomainNotFoundError).domainId).toBe(bobDomain.id);
    expect(await dbGoals(alice.id)).toHaveLength(1);
    expect(await dbGoals(bob.id)).toHaveLength(1);
  });

  it("archive et unarchive : l'id de B donne null, B inchangé", async () => {
    expect(await goalsOf(alice).archive(bobGoal.id)).toBeNull();
    expect(await goalsOf(alice).unarchive(bobGoal.id)).toBeNull();
    await bobUnchanged();
  });

  it("setImage et clearImage : l'id de B donne null, B inchangé", async () => {
    expect(await goalsOf(alice).setImage(bobGoal.id, `${alice.id}/pirate.png`)).toBeNull();
    expect(await goalsOf(alice).clearImage(bobGoal.id)).toBeNull();
    await bobUnchanged();
  });

  it("delete : l'id de B donne false, B inchangé", async () => {
    expect(await goalsOf(alice).delete(bobGoal.id)).toBe(false);
    await bobUnchanged();
  });

  it('CA7 · le domaine de B ne peut pas être supprimé par A', async () => {
    expect(await domainsOf(alice).delete(bobDomain.id)).toBe(false);
    expect(await domainsOf(bob).get(bobDomain.id)).not.toBeNull();
  });
});

describe('suppression de compte (CA7)', () => {
  it('CA7 · supprimer A emporte ses domaines et objectifs, sans toucher à B', async () => {
    const [a1, a2] = await makeDomains(alice, 'A1', 'A2');
    const [b1] = await makeDomains(bob, 'B1');
    await goalsOf(alice).create({ year: 2026, domainId: a1!.id, title: 'A actif' });
    const archived = await goalsOf(alice).create({ year: 2026, domainId: a2!.id, title: 'A arch' });
    await goalsOf(alice).archive(archived.id);
    const goalB = await goalsOf(bob).create({ year: 2026, domainId: b1!.id, title: 'B' });

    await ctx.pool.query('DELETE FROM users WHERE id = $1', [alice.id]);

    expect(await dbDomains(alice.id)).toHaveLength(0);
    expect(await dbGoals(alice.id)).toHaveLength(0);
    expect((await domainsOf(bob).list()).map((d) => d.id)).toEqual([b1!.id]);
    expect((await goalsOf(bob).listByYear(2026)).map((g) => g.id)).toEqual([goalB.id]);
  });
});

describe('lifeDomains · concurrence (verrou consultatif par utilisatrice)', () => {
  const positions = async (u: SeededUser) => (await domainsOf(u).list()).map((d) => d.position);
  const dense = (n: number) => Array.from({ length: n }, (_, i) => i);

  it('deux createDefaults simultanés : 6 domaines, pas 12', async () => {
    await Promise.all([domainsOf(alice).createDefaults(), domainsOf(alice).createDefaults()]);
    expect(await dbDomains(alice.id)).toHaveLength(DEFAULT_LIFE_DOMAINS.length);
    expect(await positions(alice)).toEqual(dense(DEFAULT_LIFE_DOMAINS.length));
  });

  it('N create simultanés : positions denses 0..n-1, aucun doublon', async () => {
    const n = 12;
    await Promise.all(
      Array.from({ length: n }, (_, i) => domainsOf(alice).create({ name: `D${i}` })),
    );
    expect(await positions(alice)).toEqual(dense(n));
  });

  it('delete simultanés de domaines différents : tous aboutissent, positions retassées, pas de 40P01', async () => {
    const ds = await makeDomains(alice, 'a', 'b', 'c', 'd', 'e', 'f');
    const results = await Promise.allSettled([
      domainsOf(alice).delete(ds[1]!.id),
      domainsOf(alice).delete(ds[2]!.id),
      domainsOf(alice).delete(ds[4]!.id),
    ]);
    for (const r of results) {
      expect(r.status === 'rejected' ? pgCode(r.reason) : null).toBeNull();
      expect(r).toMatchObject({ status: 'fulfilled', value: true });
    }
    expect((await domainsOf(alice).list()).map((d) => d.name)).toEqual(['a', 'd', 'f']);
    expect(await positions(alice)).toEqual(dense(3));
  });

  it('delete simultanés du même domaine : un true, un false, positions denses', async () => {
    const ds = await makeDomains(alice, 'a', 'b', 'c');
    const results = await Promise.all([
      domainsOf(alice).delete(ds[0]!.id),
      domainsOf(alice).delete(ds[0]!.id),
    ]);
    expect(results.sort()).toEqual([false, true]);
    expect(await positions(alice)).toEqual(dense(2));
  });

  it('create pendant un reorder : jamais de doublon de position ni de mise à jour perdue', async () => {
    for (let round = 0; round < 8; round++) {
      await resetData(ctx.pool);
      alice = await seedUser(ctx.db, `alice${round}@example.test`, 'Europe/Paris');
      const ds = await makeDomains(alice, 'a', 'b', 'c');
      const ids = ds.map((d) => d.id).reverse();
      const [reordered, created] = await Promise.allSettled([
        domainsOf(alice).reorder(ids),
        domainsOf(alice).create({ name: 'neuf' }),
      ]);
      expect(created.status).toBe('fulfilled');
      if (reordered.status === 'rejected') {
        // Le create a gagné la course : la liste fournie est périmée, refus propre (pas d'erreur SQL).
        expect(reordered.reason).toBeInstanceOf(InvalidReorderError);
      }
      expect(await positions(alice)).toEqual(dense(4));
    }
  });

  it('reorder simultanés : positions denses, dernier écrit gagne sans interblocage', async () => {
    const ds = await makeDomains(alice, 'a', 'b', 'c', 'd');
    const ids = ds.map((d) => d.id);
    const results = await Promise.allSettled([
      domainsOf(alice).reorder([...ids].reverse()),
      domainsOf(alice).reorder([ids[1]!, ids[0]!, ids[3]!, ids[2]!]),
      domainsOf(alice)
        .create({ name: 'e' })
        .then(() => []),
    ]);
    for (const r of results) {
      if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(InvalidReorderError);
    }
    expect(await positions(alice)).toEqual(dense(5));
  });

  it('deux utilisatrices différentes ne se bloquent pas ; la même attend le verrou', async () => {
    const holder = await ctx.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('select pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        DOMAINS_LOCK_NAMESPACE,
        alice.id,
      ]);
      // Bob n'est pas gêné par le verrou d'Alice.
      await expect(domainsOf(bob).create({ name: 'B' })).resolves.toMatchObject({ name: 'B' });
      // Alice attend la fin de la transaction qui tient son verrou.
      let done = false;
      const pending = domainsOf(alice)
        .create({ name: 'A' })
        .then((d) => {
          done = true;
          return d;
        });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(done).toBe(false);
      await holder.query('COMMIT');
      await expect(pending).resolves.toMatchObject({ name: 'A', position: 0 });
    } finally {
      await holder.query('ROLLBACK').catch(() => undefined);
      holder.release();
    }
  });
});

describe("annualGoals · image sous le dossier de l'utilisatrice et domaine supprimé en concurrence", () => {
  it("setImage refuse un chemin sous le dossier d'une autre utilisatrice", async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    for (const bad of [`${bob.id}/x.jpg`, 'x.jpg', `${alice.id}x/y.jpg`, `${alice.id}`]) {
      const error = await rejection(goalsOf(alice).setImage(g.id, bad));
      expect(error).toBeInstanceOf(InvalidImagePathError);
    }
    expect((await goalsOf(alice).get(g.id))?.imagePath).toBeNull();
    expect((await goalsOf(alice).setImage(g.id, `${alice.id}/x.jpg`))?.goal.imagePath).toBe(
      `${alice.id}/x.jpg`,
    );
  });

  /** Supprime le domaine dans une transaction ouverte, lance `action`, puis valide la suppression. */
  async function withDomainBeingDeleted<T>(domainId: string, action: () => Promise<T>) {
    const client = await ctx.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM life_domains WHERE id = $1', [domainId]);
      const pending = rejection(action());
      await new Promise((resolve) => setTimeout(resolve, 300));
      await client.query('COMMIT');
      return await pending;
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  }

  it('create : domaine supprimé pendant la transaction (verrou FOR SHARE) → GoalDomainNotFoundError', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const error = await withDomainBeingDeleted(d!.id, () =>
      goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
    expect(await dbGoals(alice.id)).toHaveLength(0);
  });

  it('update : domaine cible supprimé pendant la transaction → GoalDomainNotFoundError, objectif inchangé', async () => {
    const [d, target] = await makeDomains(alice, 'Santé', 'Voyages');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    const error = await withDomainBeingDeleted(target!.id, () =>
      goalsOf(alice).update(g.id, { domainId: target!.id }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
    expect((await goalsOf(alice).get(g.id))?.domainId).toBe(d!.id);
  });

  /**
   * Dépôt dont l'écriture (insert/update) échoue avec une erreur Postgres injectée, après que
   * `assertDomain` a réussi : reproduit la fenêtre où le verrou ne suffit pas (filet `domainGone`).
   */
  function goalsWithWriteError(u: SeededUser, injected: unknown) {
    const failing = {
      transaction: <T>(callback: (tx: unknown) => Promise<T>) =>
        ctx.db.transaction(async (tx) =>
          callback(
            new Proxy(tx, {
              get(target, prop, receiver) {
                if (prop === 'insert' || prop === 'update') {
                  return () => {
                    throw injected;
                  };
                }
                return Reflect.get(target, prop, receiver) as unknown;
              },
            }),
          ),
        ),
    };
    return createRepositories(failing as unknown as typeof ctx.db, u.id).annualGoals;
  }

  const fkError = (constraint: string) =>
    Object.assign(new Error('violates foreign key constraint'), { code: '23503', constraint });

  it('filet : 23503 sur annual_goals_domain_fk à la création → GoalDomainNotFoundError', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const error = await rejection(
      goalsWithWriteError(alice, fkError('annual_goals_domain_fk')).create({
        year: 2026,
        domainId: d!.id,
        title: 'T',
      }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
  });

  it('filet : 23503 enveloppée dans une cause (update) → GoalDomainNotFoundError', async () => {
    const [d, target] = await makeDomains(alice, 'Santé', 'Voyages');
    const g = await goalsOf(alice).create({ year: 2026, domainId: d!.id, title: 'T' });
    const wrapped = new Error('Failed query', { cause: fkError('annual_goals_domain_fk') });
    const error = await rejection(
      goalsWithWriteError(alice, wrapped).update(g.id, { domainId: target!.id }),
    );
    expect(error).toBeInstanceOf(GoalDomainNotFoundError);
  });

  it('filet : 23503 sur une autre contrainte (FK utilisateur) reste une erreur de base', async () => {
    const [d] = await makeDomains(alice, 'Santé');
    const injected = fkError('annual_goals_user_id_users_id_fk');
    const error = await rejection(
      goalsWithWriteError(alice, injected).create({ year: 2026, domainId: d!.id, title: 'T' }),
    );
    expect(error).toBe(injected);
    expect(error).not.toBeInstanceOf(GoalDomainNotFoundError);
  });
});
