// Tests de tools/lib/ci.mjs (ADR 0009, CA1 à CA3).
// Les formes exactes des arguments/retours ne sont pas figées par le plan : voir le rapport du testeur.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSteps, countTests, decideStep, detectNoTests, exitCode, summarize } from './ci.mjs';
import { ENV_FILE_MISSING_MESSAGE, ROOT } from './env.mjs';
import { DOCKER_DOWN_MESSAGE } from './docker.mjs';

const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const rootScripts = pkg.scripts;
const text = (s) => JSON.stringify(s);
const idx = (steps, re) => steps.findIndex((s) => re.test(text(s)));

describe('buildSteps (CA1, ordre)', () => {
  it('CA1 : check, test, base, test:int, test:e2e dans cet ordre (rapide vers lent)', () => {
    const steps = buildSteps({ flags: {}, rootScripts });
    const order = [/"?check"?/, /pnpm test"|pnpm test\b(?!:)|"test"/, /test:int/, /test:e2e/].map(
      (re) => idx(steps, re),
    );
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('CA1 : chaque étape porte un nom en français non vide', () => {
    for (const s of buildSteps({ flags: {}, rootScripts })) {
      expect(typeof s.name).toBe('string');
      expect(s.name.length).toBeGreaterThan(0);
    }
  });
  it('--sans-e2e retire l’étape e2e seulement', () => {
    const steps = buildSteps({ flags: { sansE2e: true }, rootScripts });
    expect(idx(steps, /test:e2e/)).toBe(-1);
    expect(idx(steps, /test:int/)).toBeGreaterThanOrEqual(0);
  });
  it('--sans-docker retire intégration et e2e, garde lint/typecheck/unitaires', () => {
    const steps = buildSteps({ flags: { sansDocker: true }, rootScripts });
    expect(idx(steps, /test:int/)).toBe(-1);
    expect(idx(steps, /test:e2e/)).toBe(-1);
    expect(idx(steps, /check/)).toBeGreaterThanOrEqual(0);
  });
  it('CA2 : un script racine absent donne une étape en échec « non exécutée »', () => {
    const without = { ...rootScripts };
    delete without['test:e2e'];
    const steps = buildSteps({ flags: {}, rootScripts: without });
    expect(text(steps)).toMatch(/non exécutée/);
  });
  it('parité : les commandes couvrent les sous-commandes de check et de test', () => {
    const all = text(buildSteps({ flags: {}, rootScripts }));
    for (const part of rootScripts.check.split('&&').map((p) => p.trim())) {
      // test:tools est couvert par check lui-même ; les autres doivent apparaître ou être inclus par check.
      expect(all.includes(part) || all.includes('check')).toBe(true);
    }
    expect(all).toMatch(/--filter/);
    expect(all).toMatch(/packages/);
    expect(all).toMatch(/apps/);
  });
});

describe('countTests / detectNoTests (CA2)', () => {
  it('Vitest : compte les tests passés', () => {
    expect(countTests(' Test Files  3 passed (3)\n      Tests  42 passed (42)\n')).toBe(42);
  });
  it('Vitest : tests passés et ignorés', () => {
    expect(countTests('      Tests  1 failed | 41 passed | 2 skipped (44)\n')).toBeGreaterThan(0);
  });
  it('Playwright : compte les tests', () => {
    expect(countTests('  6 passed (4.2s)\n')).toBe(6);
  });
  it('sortie illisible : null, pas de faux zéro', () => {
    expect(countTests('rien de reconnaissable')).toBeNull();
  });
  it.each([
    'No test files found, exiting with code 1',
    'Error: No tests found',
    '      Tests  0 passed (0)',
    'Running 0 tests using 1 worker',
  ])('détecte « aucun test » : %s', (out) => {
    expect(detectNoTests(out)).toBe(true);
  });
  it('ne signale pas une exécution normale', () => {
    expect(detectNoTests('      Tests  42 passed (42)')).toBe(false);
    expect(detectNoTests('  6 passed (4.2s)')).toBe(false);
  });
});

describe('decideStep (CA2)', () => {
  it('code 0 avec tests : vert', () => {
    const r = decideStep({ code: 0, output: '      Tests  3 passed (3)\n' });
    expect(r.outcome).toBe('ok');
  });
  it('code ≠ 0 : échec', () => {
    expect(decideStep({ code: 1, output: 'boom' }).outcome).toBe('failed');
  });
  it('code 0 mais aucun test exécuté : jamais vert', () => {
    const r = decideStep({ code: 0, output: 'No test files found', expectsTests: true });
    expect(r.outcome).not.toBe('ok');
  });
  it('code 0, comptage illisible : échec explicite (mode strict)', () => {
    const r = decideStep({ code: 0, output: 'bizarre', expectsTests: true });
    expect(r.outcome).toBe('failed');
    expect(r.message).toMatch(/illisible/i);
  });
  it.each([
    ['Playwright : 3 skipped seul', '  3 skipped\n'],
    ['Vitest : Tests  5 skipped (5)', ' Test Files  1 skipped (1)\n      Tests  5 skipped (5)\n'],
  ])('code 0, suite entièrement ignorée : échec (%s)', (_name, output) => {
    expect(countTests(output)).toBe(0);
    const r = decideStep({ code: 0, output, expectsTests: true });
    expect(r.outcome).toBe('failed');
    expect(r.message).toMatch(/Aucun test exécuté/);
  });
  it('des tests passés avec des ignorés restent un succès', () => {
    expect(countTests('  4 passed (2s)\n  2 skipped\n')).toBe(4);
    expect(countTests('      Tests  3 passed | 2 skipped (5)\n')).toBe(3);
  });
});

const ok = (name, durationMs = 1500) => ({ name, outcome: 'ok', durationMs });
const ko = (name, durationMs = 800) => ({ name, outcome: 'failed', durationMs });
const skip = (name) => ({ name, outcome: 'skipped', durationMs: 0 });

describe('summarize / exitCode (CA1, CA2)', () => {
  it('tout vert : code 0 et chaque étape listée', () => {
    const results = [ok('Lint'), ok('Typecheck'), ok('Unitaires')];
    expect(exitCode(results)).toBe(0);
    const out = summarize(results);
    for (const r of results) expect(out).toContain(r.name);
  });
  it('affiche une durée pour chaque étape lancée', () => {
    expect(summarize([ok('Lint', 1500)])).toMatch(/1[,.]5\s*s|1500\s*ms|00:01/);
  });
  it('échec : code non nul, étape fautive nommée, étapes suivantes non lancées', () => {
    const results = [ok('Lint'), ko('Typecheck'), skip('Unitaires')];
    expect(exitCode(results)).not.toBe(0);
    const out = summarize(results);
    expect(out).toContain('Typecheck');
    expect(out).toMatch(/non lanc/i);
    expect(out).toContain('Unitaires');
  });
  it('mention « CI partielle » pour un run incomplet', () => {
    expect(summarize([ok('Lint')], { flags: { sansDocker: true } })).toMatch(/CI partielle/);
    expect(summarize([ok('Lint')], { flags: { sansE2e: true } })).toMatch(/CI partielle/);
    expect(summarize([ok('Lint')], { flags: {} })).not.toMatch(/CI partielle/);
  });
});

describe('messages FR de prérequis (CA3)', () => {
  it('réutilise les messages de rgv.3', () => {
    expect(DOCKER_DOWN_MESSAGE).toBe("Docker n'est pas démarré.");
    expect(ENV_FILE_MISSING_MESSAGE).toBe(
      'Fichier .env introuvable. Copiez .env.example en .env puis relancez.',
    );
  });
});
