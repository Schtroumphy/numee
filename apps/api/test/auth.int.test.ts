import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AuthClient,
  count,
  createAuthContext,
  PASSWORD,
  resetAuthData,
  signedUpClient,
  TRUSTED_ORIGIN,
  userIdOf,
  type AuthContext,
} from './auth-helpers';

const MSG_BAD_CREDENTIALS = 'E-mail ou mot de passe incorrect.';
const MSG_SIGNUP_REFUSED = 'Impossible de créer le compte avec ces informations.';
const MSG_INVALID = 'Données invalides.';
const MSG_401 = 'Authentification requise.';
/**
 * LIMITE ACCEPTÉE (ADR 0007 §14, label a-confirmer) : l'inscription ouverte sans vérification
 * d'e-mail permet l'énumération (200 + cookie pour un e-mail libre, ce statut pour un e-mail pris) ;
 * le message reste générique et la limitation de débit par IP freine le sondage.
 */
const EXISTING_EMAIL_STATUS = 422;

let ctx: AuthContext;

beforeAll(async () => {
  ctx = await createAuthContext();
});
afterAll(async () => {
  await resetAuthData(ctx);
  await ctx.close();
});
beforeEach(async () => {
  await resetAuthData(ctx);
  ctx.logs.length = 0;
});

const sessionCookieName = (c: AuthClient) =>
  [...c.jar.keys()].find((k) => k.includes('session_token'));

describe('CA1 · inscription', () => {
  it('crée le compte, pose le cookie de session, ne renvoie ni mot de passe ni empreinte', async () => {
    const client = new AuthClient(ctx);
    const res = await client.signUp('Alice@Example.test', PASSWORD, 'Alice');
    expect(res.status).toBe(200);
    expect(res.setCookies.length).toBeGreaterThan(0);
    expect(sessionCookieName(client)).toBeDefined();
    expect(res.raw).not.toContain(PASSWORD);
    expect(res.raw).not.toContain('argon2');
    expect(res.raw.toLowerCase()).not.toContain('"password"');
    const rows = await ctx.pool.query<{ email: string; name: string | null }>(
      'SELECT email, name FROM users',
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]?.email).toBe('alice@example.test');
    expect(rows.rows[0]?.name).toBe('Alice');
  });

  it("nom facultatif : repli sur la partie locale de l'e-mail", async () => {
    const client = new AuthClient(ctx);
    expect((await client.signUp('camille@example.test')).status).toBe(200);
    const r = await ctx.pool.query<{ name: string | null }>('SELECT name FROM users');
    expect(r.rows[0]?.name).toBe('camille');
  });

  it('le cookie obtenu ouvre une route protégée', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    expect((await client.get('/me/settings')).status).toBe(200);
  });

  it('GET /auth/get-session renvoie l’utilisatrice sans secret', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    const res = await client.get('/auth/get-session');
    expect(res.status).toBe(200);
    expect(res.raw).toContain('alice@example.test');
    expect(res.raw).not.toContain('argon2');
    expect(res.raw.toLowerCase()).not.toContain('"password"');
  });

  it('corps de succès : seulement id, e-mail, nom ; jamais jeton, IP ni user-agent', async () => {
    const client = new AuthClient(ctx);
    const up = await client.signUp('alice@example.test', PASSWORD, 'Alice');
    const token = (await ctx.pool.query<{ token: string }>('SELECT token FROM session')).rows[0]
      ?.token;
    expect(token).toBeTruthy();
    const sessionRes = await client.get('/auth/get-session');
    const inRes = await new AuthClient(ctx).signIn('alice@example.test');
    for (const res of [up, sessionRes, inRes]) {
      expect(res.status).toBe(200);
      expect(Object.keys(res.body)).toEqual(['user']);
      expect(Object.keys(res.body['user'] as object).sort()).toEqual(['email', 'id', 'name']);
      expect(res.raw).not.toContain(token);
      expect(res.raw).not.toMatch(/token|ipAddress|userAgent/i);
    }
    expect(up.setCookies.length).toBeGreaterThan(0);
    expect(sessionCookieName(client)).toBeDefined();
  });

  it('get-session sans cookie : null', async () => {
    const res = await new AuthClient(ctx).get('/auth/get-session');
    expect(res.status).toBe(200);
    expect(res.raw).toBe('null');
  });
});

describe('liste blanche des routes /auth', () => {
  it.each([
    ['GET', '/auth/ok'],
    ['GET', '/auth/list-sessions'],
    ['POST', '/auth/change-password'],
    ['POST', '/auth/forget-password'],
    ['POST', '/auth/delete-user'],
    ['POST', '/auth/revoke-sessions'],
    ['GET', '/auth/sign-in/email'],
    ['POST', '/auth/get-session'],
    ['GET', '/auth/sign-out'],
    ['GET', '/auth/inconnue'],
  ] as const)('%s %s : 404 au format uniforme', async (method, url) => {
    const client = await signedUpClient(ctx, `liste${Math.random().toString(36).slice(2)}@a.test`);
    const res = await client.request(method, url, method === 'POST' ? { body: {} } : {});
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found', message: 'Ressource introuvable.' });
  });
});

describe('CA2 · réglages par défaut atomiques', () => {
  it('une ligne user_settings existe et GET /me/settings répond 200', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    const id = await userIdOf(ctx, 'alice@example.test');
    expect(await count(ctx, 'SELECT count(*) n FROM user_settings WHERE user_id = $1', [id])).toBe(
      1,
    );
    const res = await client.get('/me/settings');
    expect(res.status).toBe(200);
    expect(typeof res.body['timezone']).toBe('string');
    expect(res.body['loadPoints']).toBeTypeOf('object');
  });

  it('tout ou rien : si la création des réglages échoue, aucun compte ni session', async () => {
    await ctx.pool.query(`
      CREATE OR REPLACE FUNCTION test_fail_settings() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'échec forcé par le test'; END $$ LANGUAGE plpgsql`);
    await ctx.pool.query(
      'CREATE TRIGGER test_fail_settings BEFORE INSERT ON user_settings FOR EACH ROW EXECUTE FUNCTION test_fail_settings()',
    );
    try {
      const client = new AuthClient(ctx);
      const res = await client.signUp('echec@example.test');
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.setCookies).toHaveLength(0);
      expect(client.jar.size).toBe(0);
      expect(await count(ctx, 'SELECT count(*) n FROM users')).toBe(0);
      expect(await count(ctx, 'SELECT count(*) n FROM account')).toBe(0);
      expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(0);
      expect(await count(ctx, 'SELECT count(*) n FROM user_settings')).toBe(0);
      expect(res.raw).not.toContain('forcé');
    } finally {
      await ctx.pool.query('DROP TRIGGER IF EXISTS test_fail_settings ON user_settings');
      await ctx.pool.query('DROP FUNCTION IF EXISTS test_fail_settings()');
    }
    // Après réparation, la même adresse peut s'inscrire (aucun résidu).
    const retry = new AuthClient(ctx);
    expect((await retry.signUp('echec@example.test')).status).toBe(200);
  });
});

describe('CA3 · mot de passe haché', () => {
  it('account.password est argon2id, jamais en clair', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const r = await ctx.pool.query<{ password: string }>('SELECT password FROM account');
    expect(r.rows).toHaveLength(1);
    const hash = r.rows[0]!.password;
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain(PASSWORD);
    const all = JSON.stringify((await ctx.pool.query('SELECT * FROM users')).rows);
    expect(all).not.toContain(PASSWORD);
  });

  it('absent des réponses et des journaux (inscription, connexion, échec)', async () => {
    const client = new AuthClient(ctx);
    const secret = 'mot-de-passe-unique-xyz-987';
    const replies = [
      await client.signUp('alice@example.test', secret),
      await client.signIn('alice@example.test', secret),
      await client.signIn('alice@example.test', 'faux-mot-de-passe-123'),
    ];
    const hash = (await ctx.pool.query<{ password: string }>('SELECT password FROM account'))
      .rows[0]!.password;
    for (const r of replies) {
      expect(r.raw).not.toContain(secret);
      expect(r.raw).not.toContain(hash);
    }
    const logs = ctx.logs.join('');
    expect(logs.length).toBeGreaterThan(0);
    expect(logs).not.toContain(secret);
    expect(logs).not.toContain('faux-mot-de-passe-123');
    expect(logs).not.toContain(hash);
  });

  it('les cookies de session ne fuitent pas dans les journaux', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    await client.get('/me/settings');
    const value = client.jar.get(sessionCookieName(client)!)!;
    expect(ctx.logs.join('')).not.toContain(value);
  });
});

describe('CA4 · connexion', () => {
  it('enregistre une session en base, pose un cookie httpOnly SameSite=Lax non Secure en http', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const id = await userIdOf(ctx, 'alice@example.test');
    await ctx.pool.query('DELETE FROM session');
    const client = new AuthClient(ctx);
    const res = await client.signIn('alice@example.test');
    expect(res.status).toBe(200);
    expect(await count(ctx, 'SELECT count(*) n FROM session WHERE user_id = $1', [id])).toBe(1);
    const line = res.setCookies.find((c) => c.includes('session_token'));
    expect(line).toBeDefined();
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=Lax/i);
    expect(line).not.toMatch(/;\s*Secure/i);
    expect((await client.get('/me/settings')).status).toBe(200);
    // Session de 30 jours : expiration à ~30 jours.
    const exp = await ctx.pool.query<{ days: number }>(
      'SELECT extract(epoch FROM (expires_at - now())) / 86400 AS days FROM session WHERE user_id = $1',
      [id],
    );
    expect(Number(exp.rows[0]!.days)).toBeGreaterThan(29);
    expect(Number(exp.rows[0]!.days)).toBeLessThanOrEqual(30.01);
  });

  it('e-mail comparé sans tenir compte de la casse ni des espaces', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const client = new AuthClient(ctx);
    expect((await client.signIn('  ALICE@Example.TEST ')).status).toBe(200);
  });

  it('cookie Secure quand BETTER_AUTH_URL est en https', async () => {
    const secure = await createAuthContext({ baseUrl: 'https://numee.example' });
    try {
      const client = new AuthClient(secure);
      const res = await client.signUp('alice@example.test');
      expect(res.status).toBe(200);
      const line = res.setCookies.find((c) => c.includes('session_token'));
      expect(line).toMatch(/Secure/i);
      expect(line).toMatch(/HttpOnly/i);
      expect(line).toMatch(/SameSite=Lax/i);
    } finally {
      await secure.close();
    }
  });
});

describe('CA5 · erreurs génériques', () => {
  it('e-mail inconnu et mauvais mot de passe : 401, même message, même code', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const unknown = await new AuthClient(ctx).signIn('inconnue@example.test');
    const wrong = await new AuthClient(ctx).signIn('alice@example.test', 'mauvais-mot-de-passe');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.message).toBe(MSG_BAD_CREDENTIALS);
    expect(wrong.body.message).toBe(MSG_BAD_CREDENTIALS);
    expect(unknown.body.error).toBe(wrong.body.error);
    expect(unknown.setCookies).toHaveLength(0);
    expect(wrong.setCookies).toHaveLength(0);
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(1); // celle de l'inscription
  });

  it('les corps des deux échecs sont identiques (aucun indice sur l’existence du compte)', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const unknown = await new AuthClient(ctx).signIn('inconnue@example.test');
    const wrong = await new AuthClient(ctx).signIn('alice@example.test', 'mauvais-mot-de-passe');
    expect(unknown.body).toEqual(wrong.body);
  });
});

describe('CA6 · inscription refusée sans fuite et entrées invalides', () => {
  it('e-mail déjà pris : message générique, aucune session, compte existant inchangé', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const before = await ctx.pool.query('SELECT id, password FROM account');
    const sessionsBefore = await count(ctx, 'SELECT count(*) n FROM session');
    const other = new AuthClient(ctx);
    const res = await other.signUp('ALICE@example.test', 'un-autre-mot-de-passe');
    expect(res.status).toBe(EXISTING_EMAIL_STATUS);
    expect(res.body).toEqual({ error: 'sign_up_refused', message: MSG_SIGNUP_REFUSED });
    expect(res.raw.toLowerCase()).not.toMatch(/existe|exist|déjà|already/);
    expect(res.setCookies).toHaveLength(0);
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(sessionsBefore);
    expect(await count(ctx, 'SELECT count(*) n FROM users')).toBe(1);
    const after = await ctx.pool.query('SELECT id, password FROM account');
    expect(after.rows).toEqual(before.rows);
    // L'ancien mot de passe fonctionne toujours.
    expect((await new AuthClient(ctx).signIn('alice@example.test')).status).toBe(200);
  });

  it('inscriptions simultanées avec le même e-mail : une seule réussit, l’autre reçoit le message générique', async () => {
    const [a, b] = await Promise.all([
      new AuthClient(ctx).signUp('course@example.test'),
      new AuthClient(ctx).signUp('Course@Example.test', 'autre-mot-de-passe-2'),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBe(EXISTING_EMAIL_STATUS);
    const loser = a.status === 200 ? b : a;
    expect(loser.body.message).toBe(MSG_SIGNUP_REFUSED);
    expect(await count(ctx, 'SELECT count(*) n FROM users')).toBe(1);
    expect(await count(ctx, 'SELECT count(*) n FROM account')).toBe(1);
    expect(await count(ctx, 'SELECT count(*) n FROM user_settings')).toBe(1);
  });

  it.each([
    ['e-mail mal formé', { email: 'pas-un-email', password: PASSWORD }, 'email'],
    ['mot de passe trop court', { email: 'a@example.test', password: '1234567' }, 'password'],
    ['mot de passe trop long', { email: 'a@example.test', password: 'x'.repeat(129) }, 'password'],
    [
      'nom trop long',
      { email: 'a@example.test', password: PASSWORD, name: 'n'.repeat(101) },
      'name',
    ],
  ])('400 « Données invalides. » avec le champ en cause : %s', async (_label, body, field) => {
    const res = await new AuthClient(ctx).request('POST', '/auth/sign-up/email', { body });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(MSG_INVALID);
    const details = res.body.details as { field: string; message: string }[];
    expect(details.map((d) => d.field)).toContain(field);
    for (const d of details) expect(d.message).not.toMatch(/^Invalid|^Too (small|big)|expected/i);
    expect(await count(ctx, 'SELECT count(*) n FROM users')).toBe(0);
  });

  it('400 sur corps vide, JSON mal formé et connexion invalide', async () => {
    const c = new AuthClient(ctx);
    const empty = await c.request('POST', '/auth/sign-up/email', { body: {} });
    expect(empty.status).toBe(400);
    expect(empty.body.message).toBe(MSG_INVALID);
    const malformed = await ctx.app.inject({
      method: 'POST',
      url: '/auth/sign-up/email',
      headers: { 'content-type': 'application/json', origin: ctx.baseUrl, 'x-real-ip': '10.9.9.9' },
      payload: '{pas du json',
    });
    expect(malformed.statusCode).toBe(400);
    const badSignIn = await c.request('POST', '/auth/sign-in/email', {
      body: { email: 'nope', password: 'x' },
    });
    expect(badSignIn.status).toBe(400);
    expect(badSignIn.body.message).toBe(MSG_INVALID);
  });

  it('un JSON invalide sur /me/settings est toujours validé (parseur limité à /auth)', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    const res = await client.request('PATCH', '/me/settings', {
      body: { timezone: 'Pas/UnFuseau' },
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(MSG_INVALID);
  });
});

describe('CA7 · déconnexion et routes protégées', () => {
  it('supprime la session en base, efface le cookie et le rejeu répond 401', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    const replay = client.cookieHeader();
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(1);
    const out = await client.signOut();
    expect(out.status).toBe(200);
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(0);
    expect(client.jar.size).toBe(0);
    expect(
      out.setCookies.some((c) => /Max-Age=0|Expires=Thu, 01 Jan 1970|session_token=;/i.test(c)),
    ).toBe(true);
    const res = await new AuthClient(ctx).request('GET', '/me/settings', { cookie: replay });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe(MSG_401);
  });

  it('sans cookie : 401 sur toutes les routes protégées', async () => {
    const c = new AuthClient(ctx);
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const res = await c.request(method, '/me/settings', {
        ...(method === 'PATCH' ? { body: { timezone: 'Asia/Tokyo' } } : {}),
      });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe(MSG_401);
    }
  });

  it('cookie falsifié ou signature altérée : 401', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    const name = sessionCookieName(client)!;
    const value = client.jar.get(name)!;
    const altered = `${value.slice(0, -4)}${value.endsWith('AAAA') ? 'BBBB' : 'AAAA'}`;
    for (const cookie of [`${name}=${altered}`, `${name}=nimporte-quoi`, `${name}=`]) {
      const res = await new AuthClient(ctx).request('GET', '/me/settings', { cookie });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe(MSG_401);
    }
  });

  it('session expirée côté serveur : 401', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    expect((await client.get('/me/settings')).status).toBe(200);
    await ctx.pool.query("UPDATE session SET expires_at = now() - interval '1 day'");
    const res = await client.get('/me/settings');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe(MSG_401);
    expect(res.raw).not.toContain('timezone');
  });

  it('un en-tête x-user-id ou un faux x-test-session ne vaut pas session', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const id = await userIdOf(ctx, 'alice@example.test');
    const res = await new AuthClient(ctx).get('/me/settings', {
      'x-user-id': id,
      'x-test-session': id,
    });
    expect(res.status).toBe(401);
  });
});

describe('CA8 · isolation entre deux utilisatrices (vraies sessions)', () => {
  it('chacune ne voit et ne modifie que ses réglages', async () => {
    const a = await signedUpClient(ctx, 'alice@example.test');
    const b = await signedUpClient(ctx, 'bob@example.test');
    const aId = await userIdOf(ctx, 'alice@example.test');
    const bId = await userIdOf(ctx, 'bob@example.test');

    expect(
      (await a.request('PATCH', '/me/settings', { body: { timezone: 'Asia/Tokyo' } })).status,
    ).toBe(200);
    expect(
      (await b.request('PATCH', '/me/settings', { body: { timezone: 'America/Montreal' } })).status,
    ).toBe(200);

    expect((await a.get('/me/settings')).body['timezone']).toBe('Asia/Tokyo');
    expect((await b.get('/me/settings')).body['timezone']).toBe('America/Montreal');
    const rows = await ctx.pool.query<{ user_id: string; timezone: string }>(
      'SELECT user_id, timezone FROM user_settings',
    );
    expect(rows.rows.find((r) => r.user_id === aId)?.timezone).toBe('Asia/Tokyo');
    expect(rows.rows.find((r) => r.user_id === bId)?.timezone).toBe('America/Montreal');
  });

  it('user_id d’autrui dans le corps, l’URL ou un en-tête : ignoré ou refusé, jamais appliqué', async () => {
    const a = await signedUpClient(ctx, 'alice@example.test');
    const b = await signedUpClient(ctx, 'bob@example.test');
    const bId = await userIdOf(ctx, 'bob@example.test');
    const bBefore = (await b.get('/me/settings')).body['timezone'];

    for (const body of [
      { user_id: bId, timezone: 'Asia/Tokyo' },
      { userId: bId, timezone: 'Asia/Tokyo' },
    ]) {
      const res = await a.request('PATCH', '/me/settings', { body });
      expect(res.status).toBe(400);
    }
    for (const url of [`/me/settings?user_id=${bId}`, `/me/settings?userId=${bId}`]) {
      const res = await a.get(url);
      expect(res.status).toBe(200);
      expect(res.body['id']).not.toBe((await b.get('/me/settings')).body['id']);
    }
    const viaHeader = await a.get('/me/settings', { 'x-user-id': bId, 'x-test-session': bId });
    const own = await a.get('/me/settings');
    expect(viaHeader.status).toBe(200);
    expect(viaHeader.body['id']).toBe(own.body['id']);
    expect((await b.get('/me/settings')).body['timezone']).toBe(bBefore);
  });

  it('chaque session résout sa propriétaire : get-session ne mélange pas les comptes', async () => {
    const a = await signedUpClient(ctx, 'alice@example.test');
    const b = await signedUpClient(ctx, 'bob@example.test');
    const ra = await a.get('/auth/get-session');
    const rb = await b.get('/auth/get-session');
    expect(ra.raw).toContain('alice@example.test');
    expect(ra.raw).not.toContain('bob@example.test');
    expect(rb.raw).toContain('bob@example.test');
    expect(rb.raw).not.toContain('alice@example.test');
  });

  it('la déconnexion de A ne coupe pas la session de B', async () => {
    const a = await signedUpClient(ctx, 'alice@example.test');
    const b = await signedUpClient(ctx, 'bob@example.test');
    await a.signOut();
    expect((await a.get('/me/settings')).status).toBe(401);
    expect((await b.get('/me/settings')).status).toBe(200);
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(1);
  });

  it('la suppression d’un compte emporte ses sessions, comptes et réglages mais pas ceux d’autrui', async () => {
    const a = await signedUpClient(ctx, 'alice@example.test');
    const b = await signedUpClient(ctx, 'bob@example.test');
    const aId = await userIdOf(ctx, 'alice@example.test');
    await ctx.pool.query('DELETE FROM users WHERE id = $1', [aId]);
    for (const table of ['session', 'account', 'user_settings']) {
      expect(await count(ctx, `SELECT count(*) n FROM ${table} WHERE user_id = $1`, [aId])).toBe(0);
      expect(await count(ctx, `SELECT count(*) n FROM ${table}`)).toBe(1);
    }
    expect((await a.get('/me/settings')).status).toBe(401);
    expect((await b.get('/me/settings')).status).toBe(200);
  });
});

describe('contrôle d’origine (CSRF)', () => {
  it('origine étrangère refusée en connexion et en inscription, sans effet', async () => {
    await signedUpClient(ctx, 'alice@example.test');
    const sessions = await count(ctx, 'SELECT count(*) n FROM session');
    const signIn = await new AuthClient(ctx).signIn('alice@example.test', PASSWORD, {
      origin: 'https://evil.example',
    });
    expect(signIn.status).toBe(403);
    expect(signIn.setCookies).toHaveLength(0);
    const signUp = await new AuthClient(ctx).signUp('mallory@example.test', PASSWORD, 'M', {
      origin: 'https://evil.example',
    });
    expect(signUp.status).toBe(403);
    expect(await count(ctx, 'SELECT count(*) n FROM users')).toBe(1);
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(sessions);
  });

  it('déconnexion depuis une origine étrangère : session conservée', async () => {
    const client = await signedUpClient(ctx, 'alice@example.test');
    const res = await client.request('POST', '/auth/sign-out', {
      body: {},
      origin: 'https://evil.example',
    });
    expect(res.status).toBe(403);
    expect(await count(ctx, 'SELECT count(*) n FROM session')).toBe(1);
    expect((await client.get('/me/settings')).status).toBe(200);
  });

  it('origine de BETTER_AUTH_URL et origine listée dans AUTH_TRUSTED_ORIGINS acceptées', async () => {
    const own = await new AuthClient(ctx).signUp('own@example.test');
    expect(own.status).toBe(200);
    const trusted = await new AuthClient(ctx).signUp('trusted@example.test', PASSWORD, undefined, {
      origin: TRUSTED_ORIGIN,
    });
    expect(trusted.status).toBe(200);
  });
});

describe('limitation de débit sur /auth', () => {
  it('429 + Retry-After en français après dépassement, puis retour à la normale', async () => {
    const limited = await createAuthContext({ rateLimitMax: 3, rateLimitWindowS: 2 });
    try {
      const client = new AuthClient(limited, '10.200.0.1');
      for (let i = 0; i < 3; i++) {
        const r = await client.signIn('inconnue@example.test', 'mauvais-mot-de-passe');
        expect(r.status).toBe(401);
      }
      const blocked = await client.signIn('inconnue@example.test', 'mauvais-mot-de-passe');
      expect(blocked.status).toBe(429);
      expect(blocked.headers['retry-after']).toBeDefined();
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      expect(typeof blocked.body.message).toBe('string');
      expect(blocked.body.message).toMatch(/[a-zéèêàç]/i);
      expect(blocked.body.message).not.toMatch(/too many|rate limit/i);

      // Une autre IP n'est pas affectée.
      const other = new AuthClient(limited, '10.200.0.2');
      expect((await other.signIn('inconnue@example.test', 'x-mauvais')).status).toBe(401);

      await new Promise((r) => setTimeout(r, 2300));
      const again = await client.signIn('inconnue@example.test', 'mauvais-mot-de-passe');
      expect(again.status).toBe(401);
    } finally {
      await limited.close();
    }
  });

  it('l’inscription est aussi limitée', async () => {
    const limited = await createAuthContext({ rateLimitMax: 2, rateLimitWindowS: 60 });
    try {
      const ip = '10.201.0.1';
      const mk = (n: number) => new AuthClient(limited, ip).signUp(`rl${n}@example.test`);
      expect((await mk(1)).status).toBe(200);
      expect((await mk(2)).status).toBe(200);
      expect((await mk(3)).status).toBe(429);
      expect(await count(limited, 'SELECT count(*) n FROM users')).toBe(2);
    } finally {
      await resetAuthData(limited);
      await limited.close();
    }
  });

  it('pair non fiable : X-Real-IP forgé ignoré, même bucket -> 429', async () => {
    const limited = await createAuthContext({ rateLimitMax: 2, rateLimitWindowS: 60 });
    try {
      const peer = '203.0.113.9';
      const attempt = (n: number) =>
        new AuthClient(limited, `10.210.0.${n}`).signIn('inconnue@example.test', 'mauvais-mdp', {
          peer,
        });
      expect((await attempt(1)).status).toBe(401);
      expect((await attempt(2)).status).toBe(401);
      expect((await attempt(3)).status).toBe(429);
      // Un autre pair non fiable a son propre bucket.
      const other = new AuthClient(limited, '10.210.0.4');
      expect(
        (await other.signIn('inconnue@example.test', 'mauvais-mdp', { peer: '203.0.113.10' }))
          .status,
      ).toBe(401);
    } finally {
      await limited.close();
    }
  });

  it('pair de confiance : un bucket par IP annoncée', async () => {
    const limited = await createAuthContext({
      rateLimitMax: 2,
      rateLimitWindowS: 60,
      trustedProxies: ['172.18.0.0/16'],
    });
    try {
      const peer = '172.18.0.1';
      const attempt = (ip: string) =>
        new AuthClient(limited, ip).signIn('inconnue@example.test', 'mauvais-mdp', { peer });
      expect((await attempt('198.51.100.1')).status).toBe(401);
      expect((await attempt('198.51.100.1')).status).toBe(401);
      expect((await attempt('198.51.100.1')).status).toBe(429);
      expect((await attempt('198.51.100.2')).status).toBe(401);
    } finally {
      await limited.close();
    }
  });
});
