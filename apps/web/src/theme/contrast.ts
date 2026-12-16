/** Calculs de contraste WCAG 2.x (fonctions pures). */

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Convertit `#rgb` ou `#rrggbb` en composantes 0-255. Lève une erreur si invalide. */
export function parseHex(hex: string): Rgb {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) throw new Error(`Couleur hexadécimale invalide : ${hex}`);
  const digits =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((c) => c + c)
          .join('')
      : match[1];
  return {
    r: parseInt(digits.slice(0, 2), 16),
    g: parseInt(digits.slice(2, 4), 16),
    b: parseInt(digits.slice(4, 6), 16),
  };
}

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Luminance relative (0 noir, 1 blanc). */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Rapport de contraste entre deux couleurs hexadécimales (de 1 à 21). */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [light, dark] = a >= b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

/** Teinte HSL en degrés [0, 360[ d'une couleur hexadécimale (0 pour un gris). */
export function hueDegrees(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const [rn, gn, bn] = [r / 255, g / 255, b / 255] as const;
  const max = Math.max(rn, gn, bn);
  const delta = max - Math.min(rn, gn, bn);
  if (delta === 0) return 0;
  let hue: number;
  if (max === rn) hue = ((gn - bn) / delta) % 6;
  else if (max === gn) hue = (bn - rn) / delta + 2;
  else hue = (rn - gn) / delta + 4;
  return (hue * 60 + 360) % 360;
}

/** Écart angulaire minimal entre deux teintes, en degrés [0, 180]. */
export function hueDistance(hexA: string, hexB: string): number {
  const diff = Math.abs(hueDegrees(hexA) - hueDegrees(hexB));
  return Math.min(diff, 360 - diff);
}
