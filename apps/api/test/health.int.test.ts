import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext, jsonOf, type TestContext } from './helpers';

describe('GET /health', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('CA1 · base migrée : 200, status ok, database up, sans session', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(jsonOf(res)).toEqual({ status: 'ok', database: 'up' });
  });
});

describe('GET /health, base injoignable', () => {
  it('CA2 · 503, database down, sans fuite ni trace, API encore vivante', async () => {
    const ctx = await createTestContext();
    try {
      await ctx.pool.end(); // base « injoignable » : pool fermé
      const res = await ctx.app.inject({ method: 'GET', url: '/health' });
      expect(res.statusCode).toBe(503);
      expect(jsonOf(res)).toEqual({ status: 'error', database: 'down' });
      const raw = res.body;
      expect(raw).not.toMatch(/postgres(ql)?:\/\//i);
      expect(raw).not.toMatch(/password|ECONN|pool|\bat .*:\d+:\d+/i);

      // l'API reste en vie : une route non liée à la base répond encore
      const again = await ctx.app.inject({ method: 'GET', url: '/health' });
      expect(again.statusCode).toBe(503);
      const unauth = await ctx.app.inject({ method: 'GET', url: '/me/settings' });
      expect(unauth.statusCode).toBe(401);
    } finally {
      await ctx.close();
    }
  });
});
