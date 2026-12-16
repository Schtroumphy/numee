import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { DEFAULT_LIFE_DOMAINS, DEFAULT_USER_SETTINGS } from '@numee/domain';
import {
  cleanData,
  createTestPool,
  runScript,
  testDatabaseUrl,
  urlForDatabase,
  q,
} from './helpers';

let pool: pg.Pool;

beforeAll(async () => {
  pool = createTestPool();
  await cleanData(pool);
});
afterEach(async () => {
  await cleanData(pool);
});
afterAll(async () => {
  await pool.end();
});

describe('seed (CA6)', () => {
  it('CA6 · crée le compte de démo et ses réglages par défaut, retourne 0', async () => {
    const result = runScript('seed', { DATABASE_URL: testDatabaseUrl() });
    expect(result.status, result.stderr).toBe(0);
    const rows = await q(
      pool,
      `SELECT u.email, s.timezone, s.week_start, s.review_day, s.load_threshold, s.load_points
         FROM users u JOIN user_settings s ON s.user_id = u.id`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      email: 'demo@numee.local',
      timezone: DEFAULT_USER_SETTINGS.timezone,
      week_start: DEFAULT_USER_SETTINGS.weekStart,
      review_day: DEFAULT_USER_SETTINGS.reviewDay,
      load_threshold: DEFAULT_USER_SETTINGS.loadThreshold,
      load_points: DEFAULT_USER_SETTINGS.loadPoints,
    });
  });

  it('CA6 · relancer le seed ne crée aucun doublon', async () => {
    const first = runScript('seed', { DATABASE_URL: testDatabaseUrl() });
    const second = runScript('seed', { DATABASE_URL: testDatabaseUrl() });
    expect(first.status, first.stderr).toBe(0);
    expect(second.status, second.stderr).toBe(0);
    const users = await q(pool, 'SELECT count(*)::int AS n FROM users');
    const settings = await q(pool, 'SELECT count(*)::int AS n FROM user_settings');
    expect(users[0]?.n).toBe(1);
    expect(settings[0]?.n).toBe(1);
  });

  const demoDomains = () =>
    q(
      pool,
      `SELECT d.name, d.emoji, d.position FROM life_domains d JOIN users u ON u.id = d.user_id
        WHERE u.email = 'demo@numee.local' ORDER BY d.position`,
    );

  it("CA1 · le seed crée les 6 domaines par défaut du compte de démo, dans l'ordre, sans objectif", async () => {
    const result = runScript('seed', { DATABASE_URL: testDatabaseUrl() });
    expect(result.status, result.stderr).toBe(0);
    const rows = await demoDomains();
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => ({ name: r.name, emoji: r.emoji }))).toEqual(
      DEFAULT_LIFE_DOMAINS.map((d) => ({ name: d.name, emoji: d.emoji })),
    );
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(rows.map((r) => r.name)).toEqual([
      'Santé',
      'Voyages',
      'Carrière',
      'Finances',
      'Maison',
      'Relations',
    ]);
    const goals = await q(pool, 'SELECT count(*)::int AS n FROM annual_goals');
    expect(goals[0]?.n).toBe(0);
  });

  it('CA1 · relancer le seed ne duplique pas les domaines (toujours 6, mêmes positions)', async () => {
    const first = runScript('seed', { DATABASE_URL: testDatabaseUrl() });
    const second = runScript('seed', { DATABASE_URL: testDatabaseUrl() });
    expect(first.status, first.stderr).toBe(0);
    expect(second.status, second.stderr).toBe(0);
    const rows = await demoDomains();
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2, 3, 4, 5]);
    const total = await q(pool, 'SELECT count(*)::int AS n FROM life_domains');
    expect(total[0]?.n).toBe(6);
  });

  it('CA1 · le seed ne touche pas aux domaines déjà présents du compte de démo', async () => {
    expect(runScript('seed', { DATABASE_URL: testDatabaseUrl() }).status).toBe(0);
    await pool.query(
      "UPDATE life_domains SET name = 'Renommé' WHERE position = 0 AND user_id = (SELECT id FROM users WHERE email = 'demo@numee.local')",
    );
    expect(runScript('seed', { DATABASE_URL: testDatabaseUrl() }).status).toBe(0);
    const rows = await demoDomains();
    expect(rows).toHaveLength(6);
    expect(rows[0]?.name).toBe('Renommé');
  });

  it("CA6 · refus explicite si NODE_ENV=production, rien n'est écrit", async () => {
    const result = runScript('seed', { DATABASE_URL: testDatabaseUrl(), NODE_ENV: 'production' });
    expect(result.status).not.toBe(0);
    expect(result.status).not.toBeNull();
    expect(result.stderr).toMatch(/production/i);
    const rows = await q(pool, 'SELECT count(*)::int AS n FROM users');
    expect(rows[0]?.n).toBe(0);
  });

  it("CA6/CA7 · seed avant migration : « Base non migrée. Lancez d'abord pnpm db:migrate. »", async () => {
    const name = 'numee_seed_empty_test';
    const admin = createTestPool();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${name}`);
    try {
      const result = runScript('seed', { DATABASE_URL: urlForDatabase(testDatabaseUrl(), name) });
      expect(result.status).not.toBe(0);
      expect(result.status).not.toBeNull();
      expect(result.stderr).toContain("Base non migrée. Lancez d'abord pnpm db:migrate.");
      expect(result.stderr).not.toMatch(/\n\s+at /);
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end();
    }
  });
});
