// Tests des scripts d'orchestration tools/*.mjs (numee-rgv.3).
// Boîte noire : les scripts sont lancés dans une copie temporaire du dossier tools/,
// sans fichier .env, pour ne jamais toucher à Docker ni au dépôt réel.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MSG_ENV = 'Fichier .env introuvable. Copiez .env.example en .env puis relancez.';

/** @type {string} */
let sandbox;

beforeAll(() => {
  sandbox = mkdtempSync(path.join(tmpdir(), 'numee-tools-'));
  cpSync(path.join(ROOT, 'tools'), path.join(sandbox, 'tools'), {
    recursive: true,
    filter: (src) => !src.includes('node_modules'),
  });
  writeFileSync(path.join(sandbox, 'package.json'), JSON.stringify({ type: 'module' }));
});

afterAll(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

/**
 * @param {string} script
 * @param {string[]} [args]
 */
function runScript(script, args = []) {
  const res = spawnSync(process.execPath, [path.join(sandbox, 'tools', script), ...args], {
    cwd: sandbox,
    encoding: 'utf8',
    timeout: 20_000,
    env: { ...process.env, DOCS_PORT: '' },
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

describe('CA5 · .env absent', () => {
  it.each(['dev.mjs', 'deploy-local.mjs', 'test-int.mjs', 'e2e.mjs', 'ci-local.mjs'])(
    'CA5 · %s échoue avec le message français',
    (script) => {
      const { code, out } = runScript(script);
      expect(code).toBe(1);
      expect(out).toContain(MSG_ENV);
    },
  );
});

describe('CA8 · squelettes de sauvegarde', () => {
  it('CA8 · db-backup affiche le message squelette et sort en 0', () => {
    const { code, out } = runScript('db-backup.mjs');
    expect(code).toBe(0);
    expect(out).toContain('Squelette : sauvegarde non implémentée (numee-c9g.2).');
  });

  it('CA8 · db-restore sans argument sort en 1 avec le message', () => {
    const { code, out } = runScript('db-restore.mjs');
    expect(code).toBe(1);
    expect(out).toContain('Indiquez le fichier de sauvegarde à restaurer.');
  });

  it('CA8 · db-restore avec un fichier affiche le squelette et sort en 0', () => {
    const { code, out } = runScript('db-restore.mjs', ['x.sql']);
    expect(code).toBe(0);
    expect(out).toContain('numee-c9g.2');
    expect(out.toLowerCase()).toContain('squelette');
  });
});
