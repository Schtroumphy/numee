import { describe, expect, it } from 'vitest';
import { DatabaseConfigError, MESSAGES, explainDatabaseError } from './errors.js';
import { isProductionEnv, runSeed } from './seed.js';

const withCode = (code: string) => Object.assign(new Error('boom'), { code });

describe('explainDatabaseError', () => {
  it('mappe les codes de connexion, auth, base absente, table absente', () => {
    expect(explainDatabaseError(withCode('ECONNREFUSED'), undefined)).toBe(
      MESSAGES.connectionFailed,
    );
    expect(explainDatabaseError(withCode('28P01'), undefined)).toBe(MESSAGES.authFailed);
    expect(explainDatabaseError(withCode('28000'), undefined)).toBe(MESSAGES.authFailed);
    expect(explainDatabaseError(withCode('3D000'), undefined)).toBe(MESSAGES.databaseMissing);
    expect(explainDatabaseError(withCode('42P01'), undefined)).toBe(MESSAGES.notMigrated);
    expect(explainDatabaseError(new Error('x'), undefined)).toBe(MESSAGES.unexpected);
  });

  it('garde les messages exacts de la spec', () => {
    expect(MESSAGES.connectionFailed).toBe(
      'Connexion à la base impossible. Postgres est-il démarré (pnpm dev) ?',
    );
    expect(MESSAGES.missingDatabaseUrl).toBe(
      'DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.',
    );
  });

  it("ajoute le message d'origine quand DEBUG est défini", () => {
    const out = explainDatabaseError(withCode('28P01'), '1');
    expect(out.split('\n')[0]).toBe(MESSAGES.authFailed);
    expect(out).toContain('boom');
  });

  it('ne détaille pas une erreur de configuration', () => {
    expect(explainDatabaseError(new DatabaseConfigError('Oups'), '1')).toBe('Oups');
  });
});

describe('garde production du seed', () => {
  it.each(['production', 'PRODUCTION', 'Prod', ' prod '])('refuse %s', async (env) => {
    expect(isProductionEnv(env)).toBe(true);
    await expect(runSeed('postgresql://x/y', env)).rejects.toThrow(MESSAGES.seedInProduction);
  });
  it.each([undefined, 'development', 'test'])('autorise %s', (env) => {
    expect(isProductionEnv(env)).toBe(false);
  });
});
