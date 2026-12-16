import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHex } from './contrast';

const tokensCss = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');

function token(name: string): string {
  const match = new RegExp(`--color-${name}\\s*:\\s*(#[0-9a-fA-F]{3,8})\\s*;`).exec(tokensCss);
  if (!match?.[1]) throw new Error(`Token --color-${name} introuvable dans tokens.css`);
  return match[1];
}

/** Teinte HSL en degrés [0, 360[. */
function hue(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const [R, G, B] = [r / 255, g / 255, b / 255] as const;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  return (h * 60 + 360) % 360;
}

function hueDistance(a: string, b: string): number {
  const diff = Math.abs(hue(a) - hue(b));
  return Math.min(diff, 360 - diff);
}

describe('CA8 · token d’erreur dédié, distinct des tokens de charge', () => {
  it('--color-error et --color-error-bg existent', () => {
    expect(() => token('error')).not.toThrow();
    expect(() => token('error-bg')).not.toThrow();
  });

  it.each([
    ['error', 'error-bg'],
    ['error', 'surface'],
    ['error', 'canvas'],
  ])('contraste texte AA : %s sur %s >= 4,5:1', (fg, bg) => {
    const ratio = contrastRatio(token(fg), token(bg));
    expect(ratio, `${fg} sur ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['load-high', 'load-mid', 'load-low'])(
    'teinte de l’erreur à au moins 60° de %s (rouge/ambre/vert réservés à la charge)',
    (load) => {
      const distance = hueDistance(token('error'), token(load));
      expect(
        distance,
        `distance de teinte error / ${load} = ${distance.toFixed(0)}°`,
      ).toBeGreaterThanOrEqual(60);
    },
  );

  it('la teinte de l’arrière-plan d’erreur reste aussi éloignée de load-high-bg', () => {
    expect(hueDistance(token('error-bg'), token('load-high-bg'))).toBeGreaterThanOrEqual(60);
  });

  it('les valeurs d’erreur ne réutilisent aucune valeur d’un token de charge', () => {
    const loadValues = ['load-high', 'load-mid', 'load-low', 'load-high-bg', 'load-high-ink'].map(
      (n) => token(n).toLowerCase(),
    );
    expect(loadValues).not.toContain(token('error').toLowerCase());
    expect(loadValues).not.toContain(token('error-bg').toLowerCase());
  });

  it('le calcul de teinte est fiable (rouge ~0°, vert ~120°, bleu ~240°)', () => {
    expect(hue('#ff0000')).toBeCloseTo(0, 0);
    expect(hue('#00ff00')).toBeCloseTo(120, 0);
    expect(hue('#0000ff')).toBeCloseTo(240, 0);
    expect(hueDistance('#ff0000', '#ff0010')).toBeLessThan(10);
  });
});
