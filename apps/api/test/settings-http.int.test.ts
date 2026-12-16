import { eq } from 'drizzle-orm';
import { userSettings } from '@numee/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  jsonOf,
  TEST_SESSION_HEADER,
  createTestContext,
  resetData,
  seedUser,
  type SeededUser,
  type TestContext,
} from './helpers';

const MSG_401 = 'Authentification requise.';
const MSG_400 = 'Données invalides.';
const MSG_404 = 'Ressource introuvable.';
const MSG_500 = 'Une erreur est survenue.';

let ctx: TestContext;
let alice: SeededUser;
let bob: SeededUser;

const as = (user: { id: string }, extra: Record<string, string> = {}) => ({
  [TEST_SESSION_HEADER]: user.id,
  ...extra,
});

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
  ctx.logs.length = 0;
});

async function rowsOf(userId: string) {
  return ctx.db.select().from(userSettings).where(eq(userSettings.userId, userId));
}

describe('401 sans utilisateur courant', () => {
  it.each(['GET', 'PATCH', 'DELETE'] as const)(
    'CA4 · %s /me/settings sans session : 401 « Authentification requise. » sans accès aux données',
    async (method) => {
      const before = await ctx.db.select().from(userSettings);
      const res = await ctx.app.inject({
        method,
        url: '/me/settings',
        ...(method === 'PATCH' ? { payload: { timezone: 'Asia/Tokyo' } } : {}),
      });
      expect(res.statusCode).toBe(401);
      expect(jsonOf(res).message).toBe(MSG_401);
      expect(res.body).not.toContain(alice.timezone);
      expect(await ctx.db.select().from(userSettings)).toEqual(before);
    },
  );

  it('CA4 · un en-tête x-user-id seul ne vaut pas session', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/me/settings',
      headers: { 'x-user-id': alice.id },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('validation 400 en français', () => {
  it('CA3 · corps invalide : 400 « Données invalides. », champ cité, aucune écriture', async () => {
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/me/settings',
      headers: as(alice),
      payload: { timezone: 123 },
    });
    expect(res.statusCode).toBe(400);
    const body = jsonOf(res);
    expect(body.message).toBe(MSG_400);
    expect(JSON.stringify(body.details)).toContain('timezone');
    expect(res.body).not.toMatch(/ZodError|at .*:\d+:\d+/);
    expect((await rowsOf(alice.id))[0]?.timezone).toBe('Europe/Paris');
  });

  it("CA3 · l'utilisateur est identifié avant la validation (401 prime sans session)", async () => {
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/me/settings',
      payload: { timezone: 123 },
    });
    expect(res.statusCode).toBe(401);
    expect((await rowsOf(alice.id))[0]?.timezone).toBe('Europe/Paris');
  });
});

describe('bornes de validation (CA3)', () => {
  it.each([
    ['loadThreshold', { loadThreshold: 40000 }],
    ['timezone', { timezone: 'Pas/UnFuseau' }],
    ['loadPoints', { loadPoints: { appointment: 9, outing: 1, todo: 1, sport: 1 } }],
  ])('CA3 · %s hors bornes : 400, champ cité, aucune écriture', async (field, payload) => {
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/me/settings',
      headers: as(alice),
      payload,
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(jsonOf(res).details)).toContain(field);
    expect((await rowsOf(alice.id))[0]?.timezone).toBe('Europe/Paris');
  });
});

describe('user_id forgé (CA5)', () => {
  it("CA5 · en-tête x-user-id d'autrui : ignoré, données de l'utilisateur courant", async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/me/settings',
      headers: as(alice, { 'x-user-id': bob.id }),
    });
    expect(res.statusCode).toBe(200);
    expect(jsonOf(res).timezone).toBe('Europe/Paris');
    expect(res.body).not.toContain(bob.id);
  });

  it("CA5 · query user_id / userId d'autrui : ignoré", async () => {
    for (const q of [`user_id=${bob.id}`, `userId=${bob.id}`]) {
      const res = await ctx.app.inject({
        method: 'GET',
        url: `/me/settings?${q}`,
        headers: as(alice),
      });
      expect(res.statusCode).toBe(200);
      expect(jsonOf(res).timezone).toBe('Europe/Paris');
      expect(res.body).not.toContain('America/Montreal');
    }
  });

  it.each(['user_id', 'userId'])(
    "CA5 · corps avec %s d'autrui : rejeté en 400, rien n'est modifié",
    async (key) => {
      const res = await ctx.app.inject({
        method: 'PATCH',
        url: '/me/settings',
        headers: as(alice),
        payload: { timezone: 'Asia/Tokyo', [key]: bob.id },
      });
      expect(res.statusCode).toBe(400);
      expect(jsonOf(res).message).toBe(MSG_400);
      expect((await rowsOf(alice.id))[0]?.timezone).toBe('Europe/Paris');
      expect((await rowsOf(bob.id))[0]?.timezone).toBe('America/Montreal');
    },
  );

  it("CA5 · paramètres d'URL d'autrui : aucune route ne désigne un autre utilisateur", async () => {
    for (const url of [`/users/${bob.id}/settings`, `/me/settings/${bob.id}`]) {
      const res = await ctx.app.inject({ method: 'GET', url, headers: as(alice) });
      expect(res.statusCode).toBe(404);
      expect(res.body).not.toContain('America/Montreal');
    }
  });
});

describe('isolation HTTP entre deux utilisateurs (CA6)', () => {
  it('CA6 · chacun lit uniquement ses réglages', async () => {
    const a = await ctx.app.inject({ method: 'GET', url: '/me/settings', headers: as(alice) });
    const b = await ctx.app.inject({ method: 'GET', url: '/me/settings', headers: as(bob) });
    expect(jsonOf(a).timezone).toBe('Europe/Paris');
    expect(jsonOf(b).timezone).toBe('America/Montreal');
    expect(a.body).not.toContain(bob.id);
    expect(b.body).not.toContain(alice.id);
  });

  it("CA6 · la modification d'Alice n'affecte pas Bob", async () => {
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/me/settings',
      headers: as(alice),
      payload: { timezone: 'Asia/Tokyo' },
    });
    expect(res.statusCode).toBe(200);
    expect(jsonOf(res).timezone).toBe('Asia/Tokyo');
    expect((await rowsOf(alice.id))[0]?.timezone).toBe('Asia/Tokyo');
    expect((await rowsOf(bob.id))[0]?.timezone).toBe('America/Montreal');
  });

  it("CA6 · la suppression d'Alice n'affecte pas Bob ; une 2e suppression est « introuvable » (404)", async () => {
    const del = await ctx.app.inject({ method: 'DELETE', url: '/me/settings', headers: as(alice) });
    expect(del.statusCode).toBe(204);
    expect(await rowsOf(alice.id)).toHaveLength(0);
    expect(await rowsOf(bob.id)).toHaveLength(1);

    const again = await ctx.app.inject({
      method: 'DELETE',
      url: '/me/settings',
      headers: as(alice),
    });
    expect(again.statusCode).toBe(404);
    expect(jsonOf(again).message).toBe(MSG_404);
    expect(await rowsOf(bob.id)).toHaveLength(1);
  });

  it("CA6 · un utilisateur sans ligne ne voit pas celle d'un autre : 404", async () => {
    const carol = await seedUser(ctx.db, 'carol@example.test', 'Pacific/Auckland', false);
    const get = await ctx.app.inject({ method: 'GET', url: '/me/settings', headers: as(carol) });
    expect(get.statusCode).toBe(404);
    expect(jsonOf(get).message).toBe(MSG_404);
    expect(get.body).not.toMatch(/Europe\/Paris|America\/Montreal/);
    const del = await ctx.app.inject({ method: 'DELETE', url: '/me/settings', headers: as(carol) });
    expect(del.statusCode).toBe(404);
    expect(await ctx.db.select().from(userSettings)).toHaveLength(2);
  });
});

describe('500 générique (CA8)', () => {
  it('CA8 · erreur interne : 500 « Une erreur est survenue. » sans détail, journalisée', async () => {
    const own = await createTestContext(); // pool dédié, fermé pour provoquer l'erreur
    await own.pool.end(); // toute requête SQL lèvera une erreur inattendue
    const res = await own.app.inject({ method: 'GET', url: '/me/settings', headers: as(alice) });
    expect(res.statusCode).toBe(500);
    expect(jsonOf(res).message).toBe(MSG_500);
    expect(res.body).not.toMatch(/pool|select|user_settings|ECONN|Cannot use|\bat .*:\d+:\d+/i);

    const logged = own.logs.join('');
    await own.close();
    expect(logged).toMatch(/"level":50/); // niveau error de pino
    expect(logged).toMatch(/pool|end|Cannot use/i); // l'erreur réelle est côté serveur
  });

  it("CA8 · les en-têtes d'authentification ne sont pas journalisés (le sérialiseur de requête de Fastify ne les inclut pas)", async () => {
    await ctx.app.inject({
      method: 'GET',
      url: '/me/settings',
      headers: as(alice, { authorization: 'Bearer secret-token-xyz', cookie: 'sid=secret-cookie' }),
    });
    const logged = ctx.logs.join('');
    expect(logged).not.toContain('secret-token-xyz');
    expect(logged).not.toContain('secret-cookie');
  });
});
