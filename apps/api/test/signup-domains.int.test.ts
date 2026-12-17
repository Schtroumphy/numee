import { DEFAULT_LIFE_DOMAINS } from '@numee/domain';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../src/repositories/index';
import {
  AuthClient,
  count,
  createAuthContext,
  resetAuthData,
  userIdOf,
  type AuthContext,
} from './auth-helpers';

let ctx: AuthContext;

beforeAll(async () => {
  ctx = await createAuthContext();
});
afterAll(async () => {
  await ctx.pool.query('DROP TRIGGER IF EXISTS test_fail_domains ON life_domains');
  await resetAuthData(ctx);
  await ctx.close();
});
beforeEach(async () => {
  await resetAuthData(ctx);
});

const domainsOf = async (userId: string) =>
  (
    await ctx.pool.query<{ name: string; emoji: string | null; position: number }>(
      'SELECT name, emoji, position FROM life_domains WHERE user_id = $1 ORDER BY position',
      [userId],
    )
  ).rows;

describe('CA1 · domaines par défaut à l’inscription', () => {
  it('une nouvelle inscrite reçoit les 6 domaines, dans l’ordre, avec emoji', async () => {
    const res = await new AuthClient(ctx).signUp('nouvelle@example.test');
    expect(res.status).toBe(200);
    const rows = await domainsOf(await userIdOf(ctx, 'nouvelle@example.test'));
    expect(rows.map((r) => r.name)).toEqual([
      'Santé',
      'Voyages',
      'Carrière',
      'Finances',
      'Maison',
      'Relations',
    ]);
    expect(rows.map((r) => [r.name, r.emoji])).toEqual(
      DEFAULT_LIFE_DOMAINS.map((d) => [d.name, d.emoji]),
    );
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('chaque inscrite a ses propres 6 domaines (pas de partage)', async () => {
    await new AuthClient(ctx).signUp('une@example.test');
    await new AuthClient(ctx).signUp('deux@example.test');
    expect(await count(ctx, 'SELECT count(*) AS n FROM life_domains')).toBe(12);
  });

  it('pas de doublon : rejouer la création des défauts ne change rien', async () => {
    await new AuthClient(ctx).signUp('dej@example.test');
    const id = await userIdOf(ctx, 'dej@example.test');
    await createRepositories(ctx.db, id).lifeDomains.createDefaults();
    expect(await domainsOf(id)).toHaveLength(6);
  });

  it('échec de la création des domaines : inscription refusée, utilisatrice absente', async () => {
    await ctx.pool.query(`
      CREATE OR REPLACE FUNCTION test_fail_domains() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'échec simulé'; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_fail_domains BEFORE INSERT ON life_domains
        FOR EACH ROW EXECUTE FUNCTION test_fail_domains();`);
    try {
      const res = await new AuthClient(ctx).signUp('echec@example.test');
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.setCookies).toEqual([]);
    } finally {
      await ctx.pool.query('DROP TRIGGER IF EXISTS test_fail_domains ON life_domains');
    }
    expect(
      await count(ctx, "SELECT count(*) AS n FROM users WHERE lower(email) = 'echec@example.test'"),
    ).toBe(0);
    expect(await count(ctx, 'SELECT count(*) AS n FROM life_domains')).toBe(0);
    expect(await count(ctx, 'SELECT count(*) AS n FROM user_settings')).toBe(0);
  });
});
