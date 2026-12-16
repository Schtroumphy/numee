import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHex } from './contrast';

const tokensCss = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');

/** Valeur hexadécimale d'un token `--color-<nom>` lue dans tokens.css (source unique). */
function token(name: string): string {
  const match = new RegExp(`--color-${name}\\s*:\\s*(#[0-9a-fA-F]{3,8})\\s*;`).exec(tokensCss);
  if (!match?.[1]) throw new Error(`Token --color-${name} introuvable dans tokens.css`);
  return match[1];
}

describe('contrastRatio / parseHex (WCAG 2.x)', () => {
  it('noir sur blanc = 21:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });
  it('identique = 1:1', () => {
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
  it('est symétrique', () => {
    expect(contrastRatio('#3D3833', '#F7F3EA')).toBeCloseTo(
      contrastRatio('#F7F3EA', '#3D3833'),
      10,
    );
  });
  it('gris #767676 sur blanc ~ 4,54:1 (valeur de référence WCAG)', () => {
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 1);
  });
  it('accepte la forme courte #rgb et la casse', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 1);
    expect(parseHex('#abc')).toEqual(parseHex('#AABBCC'));
  });
  it('parseHex retourne les canaux 0-255', () => {
    expect(parseHex('#FF8000')).toEqual({ r: 255, g: 128, b: 0 });
  });
  it('rejette une valeur non hexadécimale', () => {
    expect(() => parseHex('rouge')).toThrow();
    expect(() => parseHex('#12')).toThrow();
  });
});

// [premier plan, arrière-plan, seuil] : paires de la palette (plan, section Palette).
const TEXT = 4.5;
const UI = 3;
const pairs: [string, string, number][] = [
  ['ink', 'canvas', TEXT],
  ['ink', 'surface', TEXT],
  ['ink-muted', 'canvas', TEXT],
  ['ink-muted', 'surface', TEXT],
  ['on-accent', 'accent', TEXT],
  ['accent-strong', 'canvas', TEXT],
  ['accent-strong', 'surface', TEXT],
  ['accent-strong', 'accent-soft', TEXT],
  ['border', 'canvas', UI],
  ['focus', 'canvas', UI],
  ['focus', 'surface', UI],
  ['load-high', 'surface', UI],
  ['load-high', 'canvas', UI],
  ['load-mid', 'surface', UI],
  ['load-mid', 'canvas', UI],
  ['load-low', 'surface', UI],
  ['load-low', 'canvas', UI],
  ['load-high-ink', 'load-high-bg', TEXT],
  ['load-mid-ink', 'load-mid-bg', TEXT],
  ['load-low-ink', 'load-low-bg', TEXT],
  ['fridge-ink', 'fridge-bg', TEXT],
  ['fridge-border', 'fridge-bg', UI],
  ['fridge-border', 'canvas', UI],
];

describe('CA8 · contraste WCAG AA des paires de tokens', () => {
  it.each(pairs)('%s sur %s >= %d:1', (fg, bg, min) => {
    const ratio = contrastRatio(token(fg), token(bg));
    expect(ratio, `${fg} sur ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
  });

  it('le nom des paires de texte (ink/accent/fridge) est bien couvert', () => {
    const covered = new Set(pairs.flatMap(([a, b]) => [a, b]));
    for (const name of [
      'ink',
      'on-accent',
      'accent',
      'fridge-ink',
      'fridge-bg',
      'canvas',
      'surface',
    ]) {
      expect(covered.has(name)).toBe(true);
    }
  });
});

describe('CA7 · focus visible et mouvement réduit dans tokens.css', () => {
  it('définit un style :focus-visible basé sur le token focus', () => {
    expect(tokensCss).toMatch(/:focus-visible\s*\{[^}]*outline[^}]*var\(--color-focus\)/s);
  });
  it('décale l’anneau (outline-offset) pour border le fond clair', () => {
    expect(tokensCss).toMatch(/:focus-visible\s*\{[^}]*outline-offset/s);
  });
  it('respecte prefers-reduced-motion', () => {
    expect(tokensCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });
});
