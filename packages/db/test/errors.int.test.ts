import { describe, expect, it } from 'vitest';
import { runScript, testDatabaseUrl, urlForDatabase } from './helpers';

const MSG_ENV = 'DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.';
const MSG_CONNEXION = 'Connexion à la base impossible. Postgres est-il démarré (pnpm dev) ?';

function expectCleanFailure(
  result: { status: number | null; stderr: string; stdout: string },
  message: string,
) {
  expect(result.status).not.toBe(0);
  expect(result.status).not.toBeNull();
  const output = result.stderr + result.stdout;
  expect(output).toContain(message);
  // aucune trace brute
  expect(output).not.toMatch(/\n\s+at .*\(.*:\d+:\d+\)/);
  expect(output).not.toMatch(/node:internal/);
  expect(output).not.toMatch(/ECONNREFUSED|AggregateError/);
}

describe.each(['migrate', 'seed'] as const)('erreurs françaises de db:%s (CA7)', (script) => {
  it('CA7 · DATABASE_URL absent : code non nul et message explicite', () => {
    expectCleanFailure(runScript(script, {}), MSG_ENV);
  });

  it('CA7 · base injoignable (port fermé) : code non nul et message explicite', () => {
    const url = new URL(urlForDatabase(testDatabaseUrl(), 'numee_test'));
    url.hostname = '127.0.0.1';
    url.port = '1';
    expectCleanFailure(runScript(script, { DATABASE_URL: url.toString() }), MSG_CONNEXION);
  });
});
