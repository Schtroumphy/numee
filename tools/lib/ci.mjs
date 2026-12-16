// Logique pure de la CI locale (ADR 0009 §11) : construction des étapes, lecture des sorties de tests,
// décision par étape, récapitulatif et code de sortie. Aucune entrée/sortie ici.

/**
 * @typedef {object} Step
 * @property {string} id identifiant stable (check, test, base, test:int, test:e2e)
 * @property {string} name libellé français affiché
 * @property {string} cmd exécutable
 * @property {string[]} args arguments
 * @property {boolean} tests la sortie est lue pour détecter « aucun test exécuté »
 * @property {boolean} docker l'étape exige Docker
 * @property {string | null} script script du package.json racine qui doit exister (sinon étape en échec)
 * @property {boolean} missing vrai si `script` est requis mais absent de `rootScripts`
 * @property {string} [problem] message français quand l'étape est en échec d'office (script absent)
 */

/**
 * @typedef {object} StepResult
 * @property {string} name nom de l'étape
 * @property {'ok' | 'failed' | 'skipped'} outcome `skipped` : étape non lancée
 * @property {number} durationMs
 * @property {string} [note] annotation ou cause de l'échec
 */

/** Commande des tests des paquets et applications seuls (les tests des outils sont dans `check`). */
export const PACKAGE_TESTS_ARGS = [
  '--filter',
  './packages/*',
  '--filter',
  './apps/*',
  '--if-present',
  'test',
];

/**
 * Construit la liste ordonnée des étapes (du plus rapide au plus lent).
 * Ordre fixe : check, test, base, test:int, test:e2e.
 * `sansDocker` ne garde que check et test ; `sansE2e` retire test:e2e.
 * Un script racine absent n'est pas retiré : l'étape est conservée et échouera (« non exécutée »).
 * @param {{ flags?: { sansDocker?: boolean, sansE2e?: boolean }, rootScripts?: Record<string, string> }} input
 * @returns {Step[]}
 */
export function buildSteps({ flags = {}, rootScripts = {} } = {}) {
  /** @type {Omit<Step, 'missing'>[] & Step[]} */
  const steps = [
    {
      id: 'check',
      name: 'Qualité (typecheck, lint, format, tests des outils)',
      cmd: 'pnpm',
      args: ['check'],
      tests: false,
      docker: false,
      script: 'check',
    },
    {
      id: 'test',
      name: 'Tests unitaires des paquets et applications',
      cmd: 'pnpm',
      args: PACKAGE_TESTS_ARGS,
      tests: true,
      docker: false,
      script: 'test',
    },
    {
      id: 'base',
      name: 'Préparation de la base de données',
      cmd: 'docker',
      args: ['compose', 'up', '-d', '--wait', 'db'],
      tests: false,
      docker: true,
      script: null,
    },
    {
      id: 'test:int',
      name: "Tests d'intégration",
      cmd: 'pnpm',
      args: ['test:int'],
      tests: true,
      docker: true,
      script: 'test:int',
    },
    {
      id: 'test:e2e',
      name: 'Tests de bout en bout (Playwright)',
      cmd: 'pnpm',
      args: ['test:e2e'],
      tests: true,
      docker: true,
      script: 'test:e2e',
    },
  ];
  for (const step of steps) {
    step.missing = step.script !== null && typeof rootScripts[step.script] !== 'string';
    if (step.missing) {
      step.problem = `Script « ${step.script} » absent du package.json : étape non exécutée.`;
    }
  }
  return steps.filter((step) => {
    if (flags.sansDocker && step.docker) return false;
    if (flags.sansE2e && step.id === 'test:e2e') return false;
    return true;
  });
}

/**
 * Retire les séquences ANSI (couleurs) d'une sortie.
 * @param {string} text
 * @returns {string}
 */
export function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '');
}

/**
 * Compte les tests exécutés (réussis + échoués) dans la sortie de Vitest et/ou de Playwright.
 * Les lignes « Tests  N passed » de Vitest sont additionnées (un par paquet) ; pour Playwright,
 * lignes « N passed », « N failed », « N flaky ». Les « N skipped » sont reconnus mais ne comptent pas
 * (une suite entièrement ignorée donne 0). « No test files found » / « No tests found » donne 0.
 * @param {string} output
 * @returns {number | null} nombre de tests, ou `null` si la sortie est illisible
 */
export function countTests(output) {
  const text = stripAnsi(output);
  let total = 0;
  let found = false;
  for (const line of text.split(/\r?\n/)) {
    const vitest = /\bTests\s+((?:\d+\s+\w+(?:\s*\|\s*)?)+)/.exec(line);
    if (vitest) {
      for (const part of vitest[1].matchAll(/(\d+)\s+(passed|failed|skipped)/g)) {
        if (part[2] !== 'skipped') total += Number(part[1]);
        found = true;
      }
      continue;
    }
    if (/\bTest Files\b/.test(line)) continue;
    const playwright = /(?:^|\s)(\d+)\s+(passed|failed|flaky|skipped)\b/.exec(line);
    if (playwright) {
      if (playwright[2] !== 'skipped') total += Number(playwright[1]);
      found = true;
    }
  }
  if (found) return total;
  if (/No test files found|No tests found|Running 0 tests/i.test(text)) return 0;
  return null;
}

/**
 * Indique qu'aucun test n'a tourné (zéro test compté, ou message « No test(s) found »).
 * @param {string} output
 * @returns {boolean}
 */
export function detectNoTests(output) {
  const text = stripAnsi(output);
  return (
    countTests(output) === 0 || /No test files found|No tests found|Running 0 tests/i.test(text)
  );
}

/**
 * Décide de l'issue d'une étape.
 * @param {{ code: number | null, output?: string, expectsTests?: boolean, missing?: boolean, problem?: string }} input
 *   `code` null : étape non lancée ; `expectsTests` : la sortie doit révéler au moins un test ;
 *   `missing` : script racine requis absent
 * @returns {{ outcome: 'ok' | 'failed', message?: string }}
 */
export function decideStep({ code, output = '', expectsTests = false, missing = false, problem }) {
  if (missing) {
    return { outcome: 'failed', message: problem ?? 'Script absent : étape non exécutée.' };
  }
  if (code === null) return { outcome: 'failed', message: 'Étape non exécutée.' };
  if (code !== 0) return { outcome: 'failed', message: `Code de sortie ${code}.` };
  if (expectsTests) {
    if (detectNoTests(output)) {
      return {
        outcome: 'failed',
        message: 'Aucun test exécuté : une suite vide n’est pas un succès.',
      };
    }
    const count = countTests(output);
    if (count === null) {
      return {
        outcome: 'failed',
        message: 'Comptage des tests illisible : impossible de prouver que des tests ont tourné.',
      };
    }
    return { outcome: 'ok', message: `${count} test${count > 1 ? 's' : ''}` };
  }
  return { outcome: 'ok' };
}

/**
 * Formate une durée en secondes lisibles.
 * @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ${Math.round(seconds - minutes * 60)} s`;
}

/**
 * Récapitulatif (tableau étape / résultat / durée). Les étapes `skipped` (après un échec) apparaissent
 * « non lancée ». Mention « CI partielle » avec `--sans-docker` ou `--sans-e2e`.
 * @param {StepResult[]} results une entrée par étape prévue, dans l'ordre
 * @param {{ flags?: { sansDocker?: boolean, sansE2e?: boolean } }} [options]
 * @returns {string}
 */
export function summarize(results, { flags = {} } = {}) {
  const rows = results.map((result) => {
    if (result.outcome === 'skipped') return [result.name, 'non lancée', '-', ''];
    return [
      result.name,
      result.outcome === 'ok' ? 'ok' : 'ÉCHEC',
      formatDuration(result.durationMs),
      result.message ?? '',
    ];
  });
  const header = ['Étape', 'Résultat', 'Durée', 'Détail'];
  const widths = header.map((title, i) =>
    Math.max(title.length, ...rows.map((row) => row[i].length)),
  );
  const format = (row) =>
    row
      .map((cell, i) => cell.padEnd(widths[i]))
      .join('  ')
      .trimEnd();
  const lines = [format(header), format(widths.map((w) => '-'.repeat(w))), ...rows.map(format)];
  lines.push('');
  if (exitCode(results) !== 0) lines.push('CI locale : ÉCHEC.');
  else if (!flags.sansDocker && !flags.sansE2e) lines.push('CI locale : succès.');
  else
    lines.push('CI locale : succès, mais CI partielle (étapes sautées par option), non complète.');
  return lines.join('\n');
}

/**
 * Code de sortie : 0 seulement si au moins une étape existe et que toutes sont `ok`.
 * @param {StepResult[]} results
 * @returns {0 | 1}
 */
export function exitCode(results) {
  if (results.length === 0) return 1;
  return results.every((result) => result.outcome === 'ok') ? 0 : 1;
}
