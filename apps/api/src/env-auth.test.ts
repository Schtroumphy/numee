import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/numee',
  BETTER_AUTH_SECRET: 'x'.repeat(40),
  BETTER_AUTH_URL: 'http://localhost:8080',
};

describe("environnement d'authentification", () => {
  it('CA1 · secret absent : arrêt avec un message français nommant la variable', () => {
    const sansSecret: Record<string, string | undefined> = { ...BASE };
    delete sansSecret['BETTER_AUTH_SECRET'];
    expect(() => parseEnv(sansSecret)).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('CA1 · secret vide : refus', () => {
    expect(() => parseEnv({ ...BASE, BETTER_AUTH_SECRET: '  ' })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('CA1 · secret de moins de 32 caractères : refus', () => {
    expect(() => parseEnv({ ...BASE, BETTER_AUTH_SECRET: 'x'.repeat(31) })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it('CA1 · secret de 32 caractères accepté', () => {
    expect(parseEnv({ ...BASE, BETTER_AUTH_SECRET: 'x'.repeat(32) }).BETTER_AUTH_SECRET).toBe(
      'x'.repeat(32),
    );
  });

  it('CA1 · valeur factice change-me-* refusée en production, tolérée hors production', () => {
    const fake = `change-me-${'0'.repeat(30)}`;
    expect(() => parseEnv({ ...BASE, BETTER_AUTH_SECRET: fake, NODE_ENV: 'production' })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
    expect(() =>
      parseEnv({ ...BASE, BETTER_AUTH_SECRET: fake, NODE_ENV: 'development' }),
    ).not.toThrow();
  });

  it('CA4 · BETTER_AUTH_URL doit être une URL sans chemin', () => {
    expect(() => parseEnv({ ...BASE, BETTER_AUTH_URL: 'pas une url' })).toThrow(/BETTER_AUTH_URL/);
    expect(() => parseEnv({ ...BASE, BETTER_AUTH_URL: 'http://localhost:8080/api' })).toThrow(
      /BETTER_AUTH_URL/,
    );
    expect(parseEnv(BASE).BETTER_AUTH_URL).toBe('http://localhost:8080');
  });

  it('origines de confiance : liste séparée par des virgules, espaces ignorés', () => {
    const env = parseEnv({
      ...BASE,
      AUTH_TRUSTED_ORIGINS: 'http://localhost:5173, https://numee.example',
    });
    expect(env.AUTH_TRUSTED_ORIGINS).toEqual(['http://localhost:5173', 'https://numee.example']);
  });

  it('origines de confiance : absentes -> liste vide ; valeur non URL -> refus', () => {
    expect(parseEnv(BASE).AUTH_TRUSTED_ORIGINS).toEqual([]);
    expect(() => parseEnv({ ...BASE, AUTH_TRUSTED_ORIGINS: 'n-importe-quoi' })).toThrow(
      /AUTH_TRUSTED_ORIGINS/,
    );
  });

  it('limitation de débit : défauts 5 requêtes / 60 s, réglables, bornes invalides refusées', () => {
    const d = parseEnv(BASE);
    expect(d.AUTH_RATE_LIMIT_MAX).toBe(5);
    expect(d.AUTH_RATE_LIMIT_WINDOW_S).toBe(60);
    const c = parseEnv({ ...BASE, AUTH_RATE_LIMIT_MAX: '3', AUTH_RATE_LIMIT_WINDOW_S: '2' });
    expect(c.AUTH_RATE_LIMIT_MAX).toBe(3);
    expect(c.AUTH_RATE_LIMIT_WINDOW_S).toBe(2);
    expect(() => parseEnv({ ...BASE, AUTH_RATE_LIMIT_MAX: '0' })).toThrow(/AUTH_RATE_LIMIT_MAX/);
    expect(() => parseEnv({ ...BASE, AUTH_RATE_LIMIT_WINDOW_S: 'abc' })).toThrow(
      /AUTH_RATE_LIMIT_WINDOW_S/,
    );
  });

  it('AUTH_TRUSTED_PROXIES : défaut loopback et réseaux privés, liste personnalisée, valeur invalide refusée', () => {
    expect(parseEnv(BASE).AUTH_TRUSTED_PROXIES).toContain('172.16.0.0/12');
    expect(
      parseEnv({ ...BASE, AUTH_TRUSTED_PROXIES: '203.0.113.0/24, ::1' }).AUTH_TRUSTED_PROXIES,
    ).toEqual(['203.0.113.0/24', '::1']);
    expect(() => parseEnv({ ...BASE, AUTH_TRUSTED_PROXIES: 'nimporte' })).toThrow(
      /AUTH_TRUSTED_PROXIES/,
    );
  });
});
