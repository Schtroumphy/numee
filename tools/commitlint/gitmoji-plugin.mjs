// Plugin commitlint local : format gitmoji de Numee (voir ADR 0001 et skill gitmoji).

const TYPES = {
  init: '🎉',
  feat: '✨',
  fix: '🐛',
  refactor: '♻',
  ui: '💄',
  test: '✅',
  docs: '📝',
  db: '🗃',
  config: '🔧',
  docker: '🐳',
  deploy: '🚀',
  security: '🔒',
  archi: '🏗',
  deps: '⬆',
  remove: '🔥',
  wip: '🚧',
};

const MAX_HEADER = 72;
const VS16 = /️/g;

/** Retire le sélecteur de variation U+FE0F. */
export const normalize = (s) => s.replace(VS16, '');

/** Message brut sans les lignes de commentaire git. */
const lines = (raw) =>
  String(raw ?? '')
    .split(/\r?\n/)
    .filter((l) => !l.startsWith('#'));

const header = (raw) => lines(raw)[0] ?? '';

/** Découpe l'en-tête : emoji (avant le premier espace), type, scope, description. */
const parse = (raw) => {
  const h = normalize(header(raw));
  const space = h.indexOf(' ');
  if (space === -1) return { emoji: h, rest: '' };
  const emoji = h.slice(0, space);
  const rest = h.slice(space + 1);
  const m = /^([^():\s]+)(?:\(([^)]*)\))?: ?(.*)$/.exec(rest);
  return m ? { emoji, rest, type: m[1], scope: m[2], description: m[3] } : { emoji, rest };
};

const isAscii = (s) => [...s].every((ch) => ch.codePointAt(0) < 128);

const REFS = /^Refs: (none|numee-[a-z0-9]+(\.\d+)*)$/;

const rules = {
  'gitmoji-emoji': (c) => {
    const { emoji, rest } = parse(c.raw);
    const ok = emoji !== '' && !isAscii(emoji) && rest !== '';
    return [ok, "L'en-tête doit commencer par un emoji suivi d'un espace."];
  },
  'gitmoji-type': (c) => {
    const { type } = parse(c.raw);
    return [
      type !== undefined && Object.hasOwn(TYPES, type),
      `Le type doit être l'un de : ${Object.keys(TYPES).join(', ')}.`,
    ];
  },
  'gitmoji-emoji-type': (c) => {
    const { emoji, type } = parse(c.raw);
    if (type === undefined || !Object.hasOwn(TYPES, type)) return [true];
    return [
      emoji === normalize(TYPES[type]),
      `L'emoji ne correspond pas au type « ${type} » (attendu : ${TYPES[type]}).`,
    ];
  },
  'gitmoji-scope': (c) => {
    const { scope } = parse(c.raw);
    return [
      scope !== undefined && /^[a-z0-9-]+$/.test(scope),
      'Le scope est obligatoire, entre parenthèses, en minuscules ASCII [a-z0-9-]+.',
    ];
  },
  'gitmoji-description': (c) => {
    const { description } = parse(c.raw);
    return [
      description !== undefined && description.trim() !== '',
      'La description après « : » ne doit pas être vide.',
    ];
  },
  'gitmoji-no-period': (c) => [
    !header(c.raw).trimEnd().endsWith('.'),
    "L'en-tête ne doit pas se terminer par un point.",
  ],
  'gitmoji-header-length': (c) => [
    [...normalize(header(c.raw))].length <= MAX_HEADER,
    `L'en-tête ne doit pas dépasser ${MAX_HEADER} caractères.`,
  ],
  'gitmoji-refs': (c) => {
    const l = lines(c.raw);
    const i = l.findIndex((x) => x.startsWith('Refs:'));
    const ok = i > 0 && REFS.test(l[i].trimEnd()) && i >= 2 && l[i - 1].trim() === '';
    return [
      ok,
      'Le trailer « Refs: none » ou « Refs: numee-<id> » est requis, séparé du corps par une ligne vide.',
    ];
  },
  'gitmoji-coauthor-order': (c) => {
    const l = lines(c.raw);
    const refs = l.findIndex((x) => x.startsWith('Refs:'));
    const co = l.findIndex((x) => /^Co-Authored-By:/i.test(x));
    return [
      co === -1 || (refs !== -1 && co > refs),
      'La ligne « Co-Authored-By: » doit venir après « Refs: ».',
    ];
  },
};

export default { rules };
