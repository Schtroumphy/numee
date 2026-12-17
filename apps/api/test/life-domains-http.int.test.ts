import { eq } from 'drizzle-orm';
import { annualGoals, lifeDomains } from '@numee/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../src/repositories/index';
import {
  TEST_SESSION_HEADER,
  createTestContext,
  resetData,
  seedUser,
  type SeededUser,
  type TestContext,
} from './helpers';

const MSG_NAME = 'Le nom du domaine est obligatoire.';
const MSG_IN_USE =
  'Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer.';
const MSG_LAST = 'Impossible de supprimer votre seul domaine tant qu’il contient des objectifs.';
const MSG_LAST_ALT =
  "Impossible de supprimer votre seul domaine tant qu'il contient des objectifs.";
const MSG_404 = 'Ressource introuvable.';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';

let ctx: TestContext;
let alice: SeededUser;
let bob: SeededUser;

const as = (user: { id: string }) => ({ [TEST_SESSION_HEADER]: user.id });

interface DomainBody {
  id: string;
  name: string;
  emoji: string | null;
  position: number;
  userId?: string;
  user_id?: string;
}
interface Body {
  error?: string;
  message?: string;
  details?: unknown;
  [k: string]: unknown;
}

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

async function call(
  user: { id: string } | null,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: unknown,
) {
  const res = await ctx.app.inject({
    method,
    url,
    headers: user ? as(user) : {},
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
  let body: unknown;
  try {
    body = res.json();
  } catch {
    body = undefined;
  }
  return { status: res.statusCode, body, raw: res.body };
}

const list = async (user: { id: string }) =>
  (await call(user, 'GET', '/life-domains')).body as DomainBody[];

async function createDomain(user: { id: string }, name: string, emoji?: string) {
  const res = await call(
    user,
    'POST',
    '/life-domains',
    emoji === undefined ? { name } : { name, emoji },
  );
  expect(res.status).toBe(201);
  return res.body as DomainBody;
}

async function addGoal(user: { id: string }, domainId: string, title: string, archived = false) {
  const goal = await createRepositories(ctx.db, user.id).annualGoals.create({
    year: 2027,
    domainId,
    title,
  });
  if (archived) {
    await ctx.db.update(annualGoals).set({ status: 'archived' }).where(eq(annualGoals.id, goal.id));
  }
  return goal;
}

const goalDomains = async (userId: string) =>
  (await ctx.db.select().from(annualGoals).where(eq(annualGoals.userId, userId))).map((g) => ({
    title: g.title,
    domainId: g.domainId,
  }));

describe('CA2 · GET /life-domains', () => {
  it('401 sans session, sans exposer de données', async () => {
    await createDomain(alice, 'Santé');
    const res = await call(null, 'GET', '/life-domains');
    expect(res.status).toBe(401);
    expect(res.raw).not.toContain('Santé');
  });

  it('liste vide : 200 []', async () => {
    const res = await call(alice, 'GET', '/life-domains');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('triée par position, sans user_id ni userId', async () => {
    const a = await createDomain(alice, 'A', '🅰️');
    const b = await createDomain(alice, 'B');
    const res = await call(alice, 'GET', '/life-domains');
    expect(res.status).toBe(200);
    const body = res.body as DomainBody[];
    expect(body.map((d) => d.id)).toEqual([a.id, b.id]);
    expect(body.map((d) => d.position)).toEqual([0, 1]);
    expect(body[0]).toMatchObject({ name: 'A', emoji: '🅰️' });
    expect(res.raw).not.toMatch(/user_?id/i);
    expect(res.raw).not.toContain(alice.id);
  });
});

describe('CA3 · POST /life-domains', () => {
  it('201, ajouté en dernière position, emoji absent => null', async () => {
    await createDomain(alice, 'Un', '1️⃣');
    const second = await createDomain(alice, 'Deux');
    expect(second.emoji).toBeNull();
    expect(second.position).toBe(1);
    expect((await list(alice)).map((d) => d.name)).toEqual(['Un', 'Deux']);
  });

  it.each(['', '   '])('nom %j : 400 avec le message exact, rien créé', async (name) => {
    const res = await call(alice, 'POST', '/life-domains', { name });
    expect(res.status).toBe(400);
    expect(res.raw).toContain(MSG_NAME);
    expect(await list(alice)).toEqual([]);
  });

  it('nom de 41 caractères : 400', async () => {
    const res = await call(alice, 'POST', '/life-domains', { name: 'x'.repeat(41) });
    expect(res.status).toBe(400);
  });

  it.each(['userId', 'user_id'])('%s dans le corps : 400, rien créé', async (key) => {
    const res = await call(alice, 'POST', '/life-domains', { name: 'Piège', [key]: bob.id });
    expect(res.status).toBe(400);
    expect(await list(alice)).toEqual([]);
    expect(await list(bob)).toEqual([]);
  });

  it('deux noms identiques sont acceptés', async () => {
    await createDomain(alice, 'Même');
    await createDomain(alice, 'Même');
    expect((await list(alice)).map((d) => d.name)).toEqual(['Même', 'Même']);
  });

  it('401 sans session', async () => {
    expect((await call(null, 'POST', '/life-domains', { name: 'X' })).status).toBe(401);
  });
});

describe('CA4 · PATCH /life-domains/:id', () => {
  it('modifie le nom, puis l’emoji, puis retire l’emoji ; relu par GET', async () => {
    const d = await createDomain(alice, 'Ancien', '🌿');
    let res = await call(alice, 'PATCH', `/life-domains/${d.id}`, { name: 'Nouveau' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: d.id, name: 'Nouveau', emoji: '🌿' });
    res = await call(alice, 'PATCH', `/life-domains/${d.id}`, { emoji: '🚀' });
    expect(res.body).toMatchObject({ name: 'Nouveau', emoji: '🚀' });
    res = await call(alice, 'PATCH', `/life-domains/${d.id}`, { emoji: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ emoji: null });
    expect(await list(alice)).toMatchObject([{ id: d.id, name: 'Nouveau', emoji: null }]);
  });

  it('nom vide : 400 avec le message exact, nom inchangé', async () => {
    const d = await createDomain(alice, 'Garde');
    const res = await call(alice, 'PATCH', `/life-domains/${d.id}`, { name: '  ' });
    expect(res.status).toBe(400);
    expect(res.raw).toContain(MSG_NAME);
    expect((await list(alice))[0]?.name).toBe('Garde');
  });

  it.each([{ position: 5 }, { userId: 'x' }, { user_id: 'x' }, { id: UNKNOWN }])(
    'champ interdit %j : 400, rien modifié',
    async (extra) => {
      const d = await createDomain(alice, 'Garde');
      const res = await call(alice, 'PATCH', `/life-domains/${d.id}`, { name: 'Autre', ...extra });
      expect(res.status).toBe(400);
      expect((await list(alice))[0]).toMatchObject({ name: 'Garde', position: 0 });
    },
  );

  it('id inexistant : 404', async () => {
    const res = await call(alice, 'PATCH', `/life-domains/${UNKNOWN}`, { name: 'X' });
    expect(res.status).toBe(404);
  });
});

describe('CA5 · PUT /life-domains/order', () => {
  it('permutation conservée, positions 0..n-1, relue à l’identique', async () => {
    const a = await createDomain(alice, 'A');
    const b = await createDomain(alice, 'B');
    const c = await createDomain(alice, 'C');
    const res = await call(alice, 'PUT', '/life-domains/order', { ids: [c.id, a.id, b.id] });
    expect(res.status).toBe(200);
    const body = res.body as DomainBody[];
    expect(body.map((d) => d.id)).toEqual([c.id, a.id, b.id]);
    expect(body.map((d) => d.position)).toEqual([0, 1, 2]);
    const reread = await list(alice);
    expect(reread.map((d) => d.id)).toEqual([c.id, a.id, b.id]);
    expect(reread.map((d) => d.position)).toEqual([0, 1, 2]);
  });

  it.each(['doublon', 'manquant', 'inconnu'])(
    '%s : 400 invalid_reorder, ordre inchangé',
    async (kind) => {
      const a = await createDomain(alice, 'A');
      const b = await createDomain(alice, 'B');
      const ids =
        kind === 'doublon' ? [a.id, a.id] : kind === 'manquant' ? [b.id] : [b.id, a.id, UNKNOWN];
      const res = await call(alice, 'PUT', '/life-domains/order', { ids });
      expect(res.status).toBe(400);
      // Un doublon est déjà refusé par le schéma Zod partagé (validation_error) ; les autres cas
      // par le repository (invalid_reorder). Dans tous les cas : 400 et aucune écriture.
      expect((res.body as Body).error).toBe(
        kind === 'doublon' ? 'validation_error' : 'invalid_reorder',
      );
      expect((await list(alice)).map((d) => d.id)).toEqual([a.id, b.id]);
    },
  );

  it('id non uuid : 400', async () => {
    await createDomain(alice, 'A');
    const res = await call(alice, 'PUT', '/life-domains/order', { ids: ['abc'] });
    expect(res.status).toBe(400);
  });

  it('401 sans session', async () => {
    expect((await call(null, 'PUT', '/life-domains/order', { ids: [UNKNOWN] })).status).toBe(401);
  });
});

describe('CA6 · DELETE sans objectif', () => {
  it('204, disparition, positions retassées 0..n-1', async () => {
    const a = await createDomain(alice, 'A');
    const b = await createDomain(alice, 'B');
    const c = await createDomain(alice, 'C');
    const res = await call(alice, 'DELETE', `/life-domains/${b.id}`);
    expect(res.status).toBe(204);
    const rest = await list(alice);
    expect(rest.map((d) => d.id)).toEqual([a.id, c.id]);
    expect(rest.map((d) => d.position)).toEqual([0, 1]);
  });

  it('déjà supprimé : 404', async () => {
    const a = await createDomain(alice, 'A');
    await call(alice, 'DELETE', `/life-domains/${a.id}`);
    expect((await call(alice, 'DELETE', `/life-domains/${a.id}`)).status).toBe(404);
  });

  it('supprimer son dernier domaine sans objectif est permis ; liste vide ensuite', async () => {
    const a = await createDomain(alice, 'Seul');
    expect((await call(alice, 'DELETE', `/life-domains/${a.id}`)).status).toBe(204);
    expect(await list(alice)).toEqual([]);
  });

  it('401 sans session', async () => {
    expect((await call(null, 'DELETE', `/life-domains/${UNKNOWN}`)).status).toBe(401);
  });
});

describe('CA7 · DELETE avec objectifs', () => {
  it('sans moveGoalsTo : 409 life_domain_in_use, message de la spec, tout intact', async () => {
    const a = await createDomain(alice, 'A');
    await createDomain(alice, 'B');
    await addGoal(alice, a.id, 'Objectif');
    const res = await call(alice, 'DELETE', `/life-domains/${a.id}`);
    expect(res.status).toBe(409);
    expect((res.body as Body).error).toBe('life_domain_in_use');
    expect((res.body as Body).message).toBe(MSG_IN_USE);
    expect(await list(alice)).toHaveLength(2);
    expect(await goalDomains(alice.id)).toEqual([{ title: 'Objectif', domainId: a.id }]);
  });

  it('avec cible : objectifs actifs ET archivés déplacés, domaine supprimé, positions continues', async () => {
    const a = await createDomain(alice, 'A');
    const b = await createDomain(alice, 'B');
    const c = await createDomain(alice, 'C');
    await addGoal(alice, a.id, 'Actif');
    await addGoal(alice, a.id, 'Archivé', true);
    const res = await call(alice, 'DELETE', `/life-domains/${a.id}?moveGoalsTo=${c.id}`);
    expect(res.status).toBe(204);
    const goals = await goalDomains(alice.id);
    expect(goals).toHaveLength(2);
    expect(goals.every((g) => g.domainId === c.id)).toBe(true);
    const rest = await list(alice);
    expect(rest.map((d) => d.id)).toEqual([b.id, c.id]);
    expect(rest.map((d) => d.position)).toEqual([0, 1]);
  });

  it('moveGoalsTo fourni pour un domaine sans objectif : suppression simple', async () => {
    const a = await createDomain(alice, 'A');
    const b = await createDomain(alice, 'B');
    expect((await call(alice, 'DELETE', `/life-domains/${a.id}?moveGoalsTo=${b.id}`)).status).toBe(
      204,
    );
    expect((await list(alice)).map((d) => d.id)).toEqual([b.id]);
  });

  it('seul domaine avec objectifs : 409 life_domain_last_with_goals', async () => {
    const a = await createDomain(alice, 'Seul');
    await addGoal(alice, a.id, 'Objectif');
    const res = await call(alice, 'DELETE', `/life-domains/${a.id}`);
    expect(res.status).toBe(409);
    expect((res.body as Body).error).toBe('life_domain_last_with_goals');
    expect([MSG_LAST, MSG_LAST_ALT]).toContain((res.body as Body).message);
    expect(await list(alice)).toHaveLength(1);
    expect(await goalDomains(alice.id)).toHaveLength(1);
  });

  it('cible = soi-même : 400 invalid_move_target, rien modifié', async () => {
    const a = await createDomain(alice, 'A');
    await createDomain(alice, 'B');
    await addGoal(alice, a.id, 'Objectif');
    const res = await call(alice, 'DELETE', `/life-domains/${a.id}?moveGoalsTo=${a.id}`);
    expect(res.status).toBe(400);
    expect((res.body as Body).error).toBe('invalid_move_target');
    expect(await list(alice)).toHaveLength(2);
    expect(await goalDomains(alice.id)).toEqual([{ title: 'Objectif', domainId: a.id }]);
  });

  it('cible inexistante : 404, rien modifié', async () => {
    const a = await createDomain(alice, 'A');
    await createDomain(alice, 'B');
    await addGoal(alice, a.id, 'Objectif');
    const res = await call(alice, 'DELETE', `/life-domains/${a.id}?moveGoalsTo=${UNKNOWN}`);
    expect(res.status).toBe(404);
    expect(await list(alice)).toHaveLength(2);
    expect(await goalDomains(alice.id)).toEqual([{ title: 'Objectif', domainId: a.id }]);
  });

  it('moveGoalsTo non uuid : 400', async () => {
    const a = await createDomain(alice, 'A');
    const res = await call(alice, 'DELETE', `/life-domains/${a.id}?moveGoalsTo=abc`);
    expect(res.status).toBe(400);
  });

  it('atomicité : un échec lors de la suppression annule le déplacement des objectifs', async () => {
    const a = await createDomain(alice, 'A');
    const b = await createDomain(alice, 'B');
    await addGoal(alice, a.id, 'Objectif');
    await ctx.pool.query(`
      CREATE OR REPLACE FUNCTION test_fail_domain_delete() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'échec simulé'; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_fail_domain_delete BEFORE DELETE ON life_domains
        FOR EACH ROW EXECUTE FUNCTION test_fail_domain_delete();`);
    try {
      const res = await call(alice, 'DELETE', `/life-domains/${a.id}?moveGoalsTo=${b.id}`);
      expect(res.status).toBe(500);
    } finally {
      await ctx.pool.query('DROP TRIGGER IF EXISTS test_fail_domain_delete ON life_domains');
    }
    expect(await goalDomains(alice.id)).toEqual([{ title: 'Objectif', domainId: a.id }]);
    expect(await list(alice)).toHaveLength(2);
  });
});

describe('CA8 · isolation entre utilisatrices A et B', () => {
  let bDomain: DomainBody;
  let bOther: DomainBody;
  let aDomain: DomainBody;

  beforeEach(async () => {
    aDomain = await createDomain(alice, 'Domaine A', '🅰️');
    bDomain = await createDomain(bob, 'Domaine B', '🅱️');
    bOther = await createDomain(bob, 'Autre B');
  });

  const untouchedB = async () => {
    const rows = await ctx.db.select().from(lifeDomains).where(eq(lifeDomains.userId, bob.id));
    expect(rows.map((r) => [r.name, r.emoji, r.position]).sort()).toEqual(
      [
        ['Domaine B', '🅱️', 0],
        ['Autre B', null, 1],
      ].sort(),
    );
  };

  it('GET n’expose jamais les domaines de B', async () => {
    const res = await call(alice, 'GET', '/life-domains');
    expect(res.raw).not.toContain('Domaine B');
    expect(res.raw).not.toContain(bDomain.id);
    expect((res.body as DomainBody[]).map((d) => d.id)).toEqual([aDomain.id]);
  });

  it('PATCH sur un domaine de B : 404 identique à un id inexistant, B inchangé', async () => {
    const foreign = await call(alice, 'PATCH', `/life-domains/${bDomain.id}`, { name: 'Piraté' });
    const missing = await call(alice, 'PATCH', `/life-domains/${UNKNOWN}`, { name: 'Piraté' });
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    expect((foreign.body as Body).message).toBe(MSG_404);
    await untouchedB();
  });

  it('DELETE sur un domaine de B : 404 identique, B inchangé', async () => {
    const foreign = await call(alice, 'DELETE', `/life-domains/${bDomain.id}`);
    const missing = await call(alice, 'DELETE', `/life-domains/${UNKNOWN}`);
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    await untouchedB();
  });

  it('DELETE avec moveGoalsTo = domaine de B : 404, objectifs de A et domaines inchangés', async () => {
    const extra = await createDomain(alice, 'Extra A');
    await addGoal(alice, aDomain.id, 'Objectif A');
    const res = await call(
      alice,
      'DELETE',
      `/life-domains/${aDomain.id}?moveGoalsTo=${bDomain.id}`,
    );
    expect(res.status).toBe(404);
    expect(await goalDomains(alice.id)).toEqual([{ title: 'Objectif A', domainId: aDomain.id }]);
    expect((await list(alice)).map((d) => d.id)).toEqual([aDomain.id, extra.id]);
    await untouchedB();
  });

  it('PUT /order avec des ids de B : 400, rien écrit chez A ni chez B', async () => {
    const res = await call(alice, 'PUT', '/life-domains/order', {
      ids: [bOther.id, bDomain.id, aDomain.id],
    });
    expect(res.status).toBe(400);
    const swap = await call(alice, 'PUT', '/life-domains/order', { ids: [bDomain.id] });
    expect(swap.status).toBe(400);
    expect((await list(alice)).map((d) => d.id)).toEqual([aDomain.id]);
    await untouchedB();
  });

  it.each(['abc', '1', '%20'])('id mal formé %j : 400 et non 500', async (id) => {
    for (const method of ['PATCH', 'DELETE'] as const) {
      const res = await call(
        alice,
        method,
        `/life-domains/${id}`,
        method === 'PATCH' ? { name: 'X' } : undefined,
      );
      expect(res.status).toBe(400);
    }
  });

  it('la création par A n’affecte pas les positions de B', async () => {
    await createDomain(alice, 'Encore A');
    await untouchedB();
  });
});
