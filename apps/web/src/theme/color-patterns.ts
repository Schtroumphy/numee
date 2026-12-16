/**
 * Détecteur de couleurs en dur (ADR 0006 §5). Source unique des motifs pour le test de scan ;
 * la règle ESLint de `eslint.config.mjs` en porte une copie, vérifiée par `eslint-colors.test.ts`.
 * Seul `theme/tokens.css` peut contenir des valeurs de couleur.
 */

const HEX = String.raw`#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b`;
const FUNCTIONS = String.raw`\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color-mix|color)\(`;

const NAMED_COLORS = [
  'aliceblue',
  'antiquewhite',
  'aqua',
  'aquamarine',
  'azure',
  'beige',
  'bisque',
  'black',
  'blanchedalmond',
  'blue',
  'blueviolet',
  'brown',
  'burlywood',
  'cadetblue',
  'chartreuse',
  'chocolate',
  'coral',
  'cornflowerblue',
  'cornsilk',
  'crimson',
  'cyan',
  'darkblue',
  'darkcyan',
  'darkgray',
  'darkgreen',
  'darkgrey',
  'darkorange',
  'darkred',
  'dimgray',
  'dimgrey',
  'dodgerblue',
  'firebrick',
  'forestgreen',
  'fuchsia',
  'gainsboro',
  'gold',
  'goldenrod',
  'gray',
  'green',
  'greenyellow',
  'grey',
  'hotpink',
  'indianred',
  'indigo',
  'ivory',
  'khaki',
  'lavender',
  'lightblue',
  'lightgray',
  'lightgreen',
  'lightgrey',
  'lightpink',
  'lime',
  'limegreen',
  'linen',
  'magenta',
  'maroon',
  'navy',
  'olive',
  'orange',
  'orangered',
  'orchid',
  'peru',
  'pink',
  'plum',
  'purple',
  'red',
  'royalblue',
  'salmon',
  'sandybrown',
  'seagreen',
  'sienna',
  'silver',
  'skyblue',
  'slateblue',
  'slategray',
  'slategrey',
  'snow',
  'tan',
  'teal',
  'tomato',
  'turquoise',
  'violet',
  'wheat',
  'white',
  'whitesmoke',
  'yellow',
  'yellowgreen',
].join('|');

const COLOR_PROPERTIES = String.raw`(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|border|fill|stroke|outline(?:-color)?)`;
const NAMED_AS_VALUE = String.raw`\b${COLOR_PROPERTIES}\s*:\s*['"]?(?:${NAMED_COLORS})\b`;

const PALETTE = [
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
].join('|');
const UTILITIES = String.raw`(?:bg|text|border|ring|fill|stroke|from|to|via|outline|divide|decoration|shadow|caret|placeholder)`;
const PALETTE_CLASS = String.raw`\b${UTILITIES}-(?:${PALETTE})-\d{2,3}\b`;
const BLACK_WHITE_CLASS = String.raw`\b${UTILITIES}-(?:white|black)\b`;

/** Motifs (sources de RegExp) d'une couleur en dur, avec un libellé lisible. */
export const COLOR_PATTERNS: readonly { readonly label: string; readonly source: string }[] = [
  { label: 'hexadécimal', source: HEX },
  { label: 'fonction de couleur', source: FUNCTIONS },
  { label: 'nom de couleur CSS', source: NAMED_AS_VALUE },
  { label: 'classe de palette Tailwind', source: PALETTE_CLASS },
  { label: 'classe blanc/noir Tailwind', source: BLACK_WHITE_CLASS },
];

/** Renvoie les extraits du texte qui sont des couleurs en dur (liste vide si aucune). */
export function findHardcodedColors(text: string): string[] {
  const found: string[] = [];
  for (const { source } of COLOR_PATTERNS) {
    for (const match of text.matchAll(new RegExp(source, 'g'))) found.push(match[0]);
  }
  return found;
}
