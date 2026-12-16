// Tests du plugin commitlint gitmoji (niveau 1 du plan numee-rgv.2).
// Aucun commit réel : on charge la config racine puis on lint des chaînes.
// Le sélecteur de variation U+FE0F est toujours écrit en échappement.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import load from '@commitlint/load';
import lint from '@commitlint/lint';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VS16 = '️';

// Emoji composés écrits en échappement (♻ 🗃 🏗 ⬆).
const RECYCLE = '♻';
const CARD_BOX = '\u{1F5C3}';
const BUILDING = '\u{1F3D7}';
const UP_ARROW = '⬆';

const REFS = 'Refs: numee-rgv.2';

/** @type {{ rules: object, opts: object }} */
let setup;

beforeAll(async () => {
  const loaded = await load({}, { file: 'commitlint.config.mjs', cwd: ROOT });
  setup = {
    rules: loaded.rules,
    opts: {
      plugins: loaded.plugins,
      ignores: loaded.ignores,
      defaultIgnores: loaded.defaultIgnores,
      parserOpts: loaded.parserPreset?.parserOpts,
    },
  };
});

const run = (message) => lint(message, setup.rules, setup.opts);
const msg = (header, ...rest) => [header, '', ...rest].join('\n');
const withRefs = (header, refs = REFS) => msg(header, refs);
const names = (report) => report.errors.map((e) => e.name);

// Mots/expressions attendus dans un message d'erreur français.
const FRENCH =
  /(doit|obligatoire|inconnu|correspond|vide|point final|dépass|caractères|après|avant|ligne|commence|absent|invalide|format)/i;
const ENGLISH = /\b(must|should|cannot|may not|is required|found)\b/i;

const expectRefused = async (message, rule) => {
  const report = await run(message);
  expect(report.valid).toBe(false);
  expect(names(report)).toContain(rule);
  const err = report.errors.find((e) => e.name === rule);
  expect(err.message).toMatch(FRENCH);
  expect(err.message).not.toMatch(ENGLISH);
};

const expectAccepted = async (message) => {
  const report = await run(message);
  expect(report.errors.map((e) => `${e.name}: ${e.message}`)).toEqual([]);
  expect(report.valid).toBe(true);
};

// 16 paires emoji/type du skill gitmoji.
const SIMPLE_PAIRS = [
  ['\u{1F389}', 'init'],
  ['✨', 'feat'],
  ['\u{1F41B}', 'fix'],
  ['\u{1F484}', 'ui'],
  ['✅', 'test'],
  ['\u{1F4DD}', 'docs'],
  ['\u{1F527}', 'config'],
  ['\u{1F433}', 'docker'],
  ['\u{1F680}', 'deploy'],
  ['\u{1F512}', 'security'],
  ['\u{1F525}', 'remove'],
  ['\u{1F6A7}', 'wip'],
];
const COMPOSED_PAIRS = [
  [RECYCLE, 'refactor'],
  [CARD_BOX, 'db'],
  [BUILDING, 'archi'],
  [UP_ARROW, 'deps'],
];

describe('paires emoji/type valides', () => {
  it('couvre bien 16 types', () => {
    expect(SIMPLE_PAIRS.length + COMPOSED_PAIRS.length).toBe(16);
  });

  it.each(SIMPLE_PAIRS)('%s %s accepté', async (emoji, type) => {
    await expectAccepted(withRefs(`${emoji} ${type}(web): ajouter la chose`));
  });

  it.each(COMPOSED_PAIRS)('%s %s accepté sans U+FE0F', async (emoji, type) => {
    await expectAccepted(withRefs(`${emoji} ${type}(web): ajouter la chose`));
  });

  it.each(COMPOSED_PAIRS)('%s %s accepté avec U+FE0F', async (emoji, type) => {
    await expectAccepted(withRefs(`${emoji}${VS16} ${type}(web): ajouter la chose`));
  });
});

describe('CA8 · commit bien formé accepté', () => {
  const header = '\u{1F527} config(web): ajouter la config du lint';

  it('CA8 avec Refs: numee-rgv.2', async () => {
    await expectAccepted(withRefs(header));
  });

  it('CA8 avec Refs: none', async () => {
    await expectAccepted(withRefs(header, 'Refs: none'));
  });

  it('CA8 avec Co-Authored-By après Refs', async () => {
    await expectAccepted(
      `${header}\n\n${REFS}\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`,
    );
  });

  it('CA8 avec corps puis Refs séparé par une ligne vide', async () => {
    await expectAccepted(msg(header, 'Le pourquoi du changement.', '', REFS));
  });
});

describe('CA9 · commit mal formé refusé', () => {
  it('CA9a sans emoji', async () => {
    await expectRefused(withRefs('feat(web): ajouter x'), 'gitmoji-emoji');
  });

  it('CA9b type inconnu', async () => {
    await expectRefused(withRefs('✨ truc(web): ajouter x'), 'gitmoji-type');
  });

  it('CA9c emoji qui ne correspond pas au type', async () => {
    await expectRefused(withRefs('\u{1F41B} feat(web): ajouter x'), 'gitmoji-emoji-type');
  });

  it('CA9c emoji inconnu avec un type valide', async () => {
    await expectRefused(withRefs('\u{1F600} feat(web): ajouter x'), 'gitmoji-emoji-type');
  });

  it('CA9d sans scope', async () => {
    await expectRefused(withRefs('✨ feat: ajouter x'), 'gitmoji-scope');
  });

  it('CA9d scope vide', async () => {
    await expectRefused(withRefs('✨ feat(): ajouter x'), 'gitmoji-scope');
  });

  it('CA9d scope avec majuscule ou accent refusé', async () => {
    await expectRefused(withRefs('✨ feat(Web): ajouter x'), 'gitmoji-scope');
    await expectRefused(withRefs('\u{1F527} config(qualité): ajouter x'), 'gitmoji-scope');
  });

  it('CA9e description vide', async () => {
    await expectRefused(withRefs('✨ feat(web): '), 'gitmoji-description');
    await expectRefused(withRefs('✨ feat(web):'), 'gitmoji-description');
  });

  it('CA9f première ligne de plus de 72 caractères', async () => {
    await expectRefused(withRefs(headerOfLength(73)), 'gitmoji-header-length');
  });

  it('CA9g point final à la description', async () => {
    await expectRefused(withRefs('✨ feat(web): ajouter x.'), 'gitmoji-no-period');
  });

  it('CA9h trailer Refs absent', async () => {
    await expectRefused('✨ feat(web): ajouter x', 'gitmoji-refs');
    await expectRefused(msg('✨ feat(web): ajouter x', 'Un corps sans trailer.'), 'gitmoji-refs');
  });

  it('CA9h trailer Refs vide', async () => {
    await expectRefused(withRefs('✨ feat(web): ajouter x', 'Refs:'), 'gitmoji-refs');
    await expectRefused(withRefs('✨ feat(web): ajouter x', 'Refs: '), 'gitmoji-refs');
  });

  it('CA9h trailer Refs avec un id invalide', async () => {
    await expectRefused(withRefs('✨ feat(web): ajouter x', 'Refs: truc'), 'gitmoji-refs');
  });

  it('CA9i Co-Authored-By placé avant Refs', async () => {
    await expectRefused(
      msg(
        '✨ feat(web): ajouter x',
        'Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>',
        REFS,
      ),
      'gitmoji-coauthor-order',
    );
  });
});

describe('exemptions et cas spéciaux', () => {
  it.each([
    "Merge branch 'feature/x' into develop",
    'fixup! ✨ feat(web): ajouter x',
    'squash! ✨ feat(web): ajouter x',
  ])('%s est exempté', async (message) => {
    const report = await run(message);
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it('wip accepté', async () => {
    await expectAccepted(withRefs('\u{1F6A7} wip(web): esquisser la page'));
  });
});

/** En-tête valide de exactement `n` points de code (emoji compté pour 1). */
function headerOfLength(n) {
  const prefix = '✨ feat(web): ';
  const pad = n - [...prefix].length;
  const header = prefix + 'a'.repeat(pad);
  expect([...header].length).toBe(n);
  return header;
}

describe('limites', () => {
  it('72 points de code accepté', async () => {
    await expectAccepted(withRefs(headerOfLength(72)));
  });

  it('73 points de code refusé', async () => {
    await expectRefused(withRefs(headerOfLength(73)), 'gitmoji-header-length');
  });

  it('U+FE0F ne compte pas dans la longueur (72 accepté avec emoji composé)', async () => {
    const prefix = `${RECYCLE}${VS16} refactor(web): `;
    const header = prefix + 'a'.repeat(72 - [...prefix.replaceAll(VS16, '')].length);
    expect([...header.replaceAll(VS16, '')].length).toBe(72);
    await expectAccepted(withRefs(header));
  });

  it('les points de code comptent, pas les unités UTF-16 (emoji dans la description)', async () => {
    const prefix = '✨ feat(web): ';
    const header = prefix + '\u{1F600}'.repeat(72 - [...prefix].length);
    expect([...header].length).toBe(72);
    expect(header.length).toBeGreaterThan(72);
    await expectAccepted(withRefs(header));
  });

  it('Refs collé à la ligne précédente sans ligne vide refusé', async () => {
    await expectRefused('✨ feat(web): ajouter x\n\nUn corps.\nRefs: numee-rgv.2', 'gitmoji-refs');
    await expectRefused('✨ feat(web): ajouter x\nRefs: none', 'gitmoji-refs');
  });

  it('Refs: none accepté', async () => {
    await expectAccepted(withRefs('\u{1F389} init(docs): initialiser', 'Refs: none'));
  });

  it('Refs: numee-rgv.2 accepté', async () => {
    await expectAccepted(withRefs('\u{1F527} config(web): configurer', 'Refs: numee-rgv.2'));
  });

  it('Refs: numee-ab12 accepté', async () => {
    await expectAccepted(withRefs('\u{1F527} config(web): configurer', 'Refs: numee-ab12'));
  });
});
