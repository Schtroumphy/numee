import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const URL_OK = 'postgresql://u:p@localhost:5432/numee';
/** Variables d'authentification valides, requises par parseEnv (ADR 0007 §12). */
const AUTH = { BETTER_AUTH_SECRET: 'x'.repeat(40), BETTER_AUTH_URL: 'http://localhost:5173' };

describe("environnement de l'API", () => {
  it('DATABASE_URL absente : message français explicite', () => {
    expect(() => parseEnv({})).toThrow(
      'DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.',
    );
  });

  it('DATABASE_URL vide : même message', () => {
    expect(() => parseEnv({ DATABASE_URL: '' })).toThrow('DATABASE_URL introuvable.');
  });

  it('valeurs par défaut : port 3000, hôte 0.0.0.0', () => {
    const env = parseEnv({ ...AUTH, DATABASE_URL: URL_OK });
    expect(env.API_PORT).toBe(3000);
    expect(env.API_HOST).toBe('0.0.0.0');
    expect(env.DATABASE_URL).toBe(URL_OK);
  });

  it('port et hôte configurables', () => {
    const env = parseEnv({
      ...AUTH,
      DATABASE_URL: URL_OK,
      API_PORT: '4100',
      API_HOST: '127.0.0.1',
    });
    expect(env.API_PORT).toBe(4100);
    expect(env.API_HOST).toBe('127.0.0.1');
  });

  it('API_PORT invalide : refus', () => {
    expect(() => parseEnv({ ...AUTH, DATABASE_URL: URL_OK, API_PORT: 'abc' })).toThrow();
  });

  it('LOG_LEVEL : défaut info, valeur valide acceptée', () => {
    expect(parseEnv({ ...AUTH, DATABASE_URL: URL_OK }).LOG_LEVEL).toBe('info');
    expect(parseEnv({ ...AUTH, DATABASE_URL: URL_OK, LOG_LEVEL: 'debug' }).LOG_LEVEL).toBe('debug');
  });

  it('LOG_LEVEL invalide : message français', () => {
    expect(() => parseEnv({ ...AUTH, DATABASE_URL: URL_OK, LOG_LEVEL: 'bavard' })).toThrow(
      'LOG_LEVEL doit être',
    );
  });
});
