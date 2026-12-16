import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findHardcodedColors } from './color-patterns';

const webRoot = fileURLToPath(new URL('../../', import.meta.url));
const tokensPath = join(webRoot, 'src/theme/tokens.css');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe('findHardcodedColors : cas positifs (doit détecter)', () => {
  it.each([
    ['hex 6', "const c = '#4A6B4E';"],
    ['hex 3', 'color: #fff;'],
    ['hex 8 (alpha)', 'color: #4A6B4Eaa;'],
    ['hex 4', 'color: #fffa;'],
    ['rgb()', 'color: rgb(1, 2, 3);'],
    ['rgba()', 'color: rgba(1, 2, 3, 0.5);'],
    ['hsl()', 'color: hsl(120 40% 50%);'],
    ['hsla()', 'color: hsla(120, 40%, 50%, 1);'],
    ['oklch()', 'color: oklch(0.7 0.1 140);'],
    ['oklab()', 'color: oklab(0.7 0.1 0.1);'],
    ['color-mix()', 'color: color-mix(in srgb, red, blue);'],
    ['nom CSS comme valeur (CSS)', 'background: red;'],
    ['nom CSS comme valeur (style JSX)', "style={{ color: 'tomato' }}"],
    ['classe arbitraire', '<div className="bg-[#fff]" />'],
    ['classe de palette Tailwind', '<div className="bg-red-500" />'],
    ['text-slate-700', '<p className="text-slate-700" />'],
    ['bg-white', '<div className="bg-white" />'],
    ['text-black', '<div className="text-black" />'],
  ])('détecte : %s', (_label, source) => {
    expect(findHardcodedColors(source).length).toBeGreaterThan(0);
  });
});

describe('findHardcodedColors : cas négatifs (ne doit pas détecter)', () => {
  it.each([
    ['ancre href', '<a href="#main">Aller</a>'],
    ['ancre de section', "const to = '/page#section';"],
    ['id CSS', '#root { margin: 0; }'],
    ['classes sémantiques', '<div className="bg-canvas text-ink" />'],
    ['accent', '<a className="bg-accent text-on-accent" />'],
    ['classe load-high', '<div className="bg-load-high" />'],
    ['classe fridge', '<div className="border-fridge-border" />'],
    ['variable CSS', 'color: var(--color-ink);'],
    ['mot contenant un nom de couleur', 'const redirect = "tomatoes"; const orangeade = 1;'],
    ['texte français', "const t = 'Retour à Aujourd’hui';"],
    ['transparent / currentColor', 'border-color: transparent; fill: currentColor;'],
    ['import tailwind', "@import 'tailwindcss';"],
    ['identifiants courts', 'const bad1 = 1; const abc = 2;'],
    ['commentaire de tâche', '// voir numee-rgv.8'],
  ])('ne détecte pas : %s', (_label, source) => {
    expect(findHardcodedColors(source)).toEqual([]);
  });
});

describe('CA5 · aucune couleur en dur hors tokens.css', () => {
  // Les fichiers de test contiennent volontairement des exemples de couleurs : seul le code livré est scanné.
  const files = [
    ...walk(join(webRoot, 'src')).filter(
      (f) => /\.(ts|tsx|css)$/.test(f) && !/\.test\.tsx?$/.test(f),
    ),
    join(webRoot, 'index.html'),
  ].filter((f) => f !== tokensPath);

  it('le scan couvre des fichiers (garde contre un scan vide)', () => {
    expect(files.length).toBeGreaterThan(3);
  });

  it('tokens.css existe (et est le seul exclu)', () => {
    expect(statSync(tokensPath).isFile()).toBe(true);
  });

  it.each(files.map((f) => [relative(webRoot, f), f] as const))(
    '%s : aucune couleur',
    (_rel, file) => {
      expect(
        findHardcodedColors(readFileSync(file, 'utf8')),
        `couleurs en dur dans ${file}`,
      ).toEqual([]);
    },
  );
});

describe('CA5 · tokens charge et frigo, non utilisés par la navigation', () => {
  const tokens = readFileSync(tokensPath, 'utf8');

  it.each(['load-high', 'load-mid', 'load-low', 'fridge-bg', 'fridge-ink', 'fridge-border'])(
    'token --color-%s présent',
    (name) => {
      expect(tokens).toMatch(new RegExp(`--color-${name}\\s*:`));
    },
  );

  it('expose le contour pointillé du frigo comme token', () => {
    expect(tokens).toMatch(/--[\w-]*fridge[\w-]*\s*:\s*dashed/);
  });

  it('désactive la palette Tailwind par défaut (--color-*: initial)', () => {
    expect(tokens).toMatch(/--color-\*\s*:\s*initial/);
  });

  it('sidebar, layout et lien d’évitement n’utilisent ni load-* ni fridge', () => {
    for (const f of ['Sidebar.tsx', 'AppLayout.tsx', 'SkipLink.tsx']) {
      const src = readFileSync(join(webRoot, 'src/layout', f), 'utf8');
      expect(src, f).not.toMatch(/load-(high|mid|low)|fridge/);
    }
  });
});
