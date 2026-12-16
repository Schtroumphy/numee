import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../settings.js';
import { LoadInputError } from './errors.js';
import type { LoadItem, WeekLoadInput } from './types.js';
import { computeWeekLoad } from './week.js';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof LoadInputError ? error.code : `autre:${String(error)}`;
  }
  return undefined;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

const WEEK = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
];

const personal = (
  id: string,
  type: 'appointment' | 'outing' | 'todo' | 'sport',
  points: number,
): LoadItem => ({ kind: 'personal', id, type, points });

const external = (id: string, startsAt: string, endsAt: string): LoadItem => ({
  kind: 'external',
  id,
  startsAt,
  endsAt,
});

/** CA2 : rendez-vous 1, sortie 2, tâche 0, sport 0, événement externe de 3 h. */
const CA2_ITEMS: LoadItem[] = [
  personal('rdv', 'appointment', 1),
  personal('sortie', 'outing', 2),
  personal('tache', 'todo', 0),
  personal('sport', 'sport', 0),
  external('ext', '2026-12-17T14:00:00Z', '2026-12-17T17:00:00Z'),
];

function input(overrides: Partial<WeekLoadInput> = {}): WeekLoadInput {
  return { weekDays: WEEK, daysOff: [], threshold: 12, items: [], ...overrides };
}

describe('computeWeekLoad : score (CA2)', () => {
  it('additionne 1 + 2 + 0 + 0 + 2 = 5', () => {
    const load = computeWeekLoad(input({ items: CA2_ITEMS }));
    expect(load.points).toBe(5);
    expect(load.personalPoints).toBe(3);
    expect(load.externalPoints).toBe(2);
    expect(load.byType).toEqual({ appointment: 1, outing: 2, todo: 0, sport: 0 });
    expect(load.level).toBe('green');
    expect(load.ratio).toBeCloseTo(5 / 12, 12);
  });

  it('une semaine sans élément vaut 0, vert, avec les 4 types à 0', () => {
    const load = computeWeekLoad(input());
    expect(load.points).toBe(0);
    expect(load.personalPoints).toBe(0);
    expect(load.externalPoints).toBe(0);
    expect(load.byType).toEqual({ appointment: 0, outing: 0, todo: 0, sport: 0 });
    expect(load.level).toBe('green');
    expect(load.ratio).toBe(0);
    expect(load.reasons).toEqual([]);
  });

  it('cumule les points par type', () => {
    const load = computeWeekLoad(
      input({
        items: [
          personal('a', 'appointment', 2),
          personal('b', 'appointment', 3),
          personal('c', 'sport', 4),
        ],
      }),
    );
    expect(load.byType).toEqual({ appointment: 5, outing: 0, todo: 0, sport: 4 });
    expect(load.personalPoints).toBe(9);
    expect(load.points).toBe(9);
  });

  it('un événement externe sur plusieurs jours suit sa durée totale, sans plafond', () => {
    const load = computeWeekLoad(
      input({ items: [external('long', '2026-12-14T08:00:00Z', '2026-12-17T08:00:00Z')] }),
    );
    expect(load.externalPoints).toBe(36);
    expect(load.level).toBe('red');
  });

  it('un élément placé sur un jour off garde ses points', () => {
    const items = [personal('a', 'appointment', 3), personal('b', 'todo', 2)];
    const withoutOff = computeWeekLoad(input({ items }));
    const withOff = computeWeekLoad(input({ items, daysOff: ['2026-12-16'] }));
    expect(withOff.points).toBe(withoutOff.points);
    expect(withOff.points).toBe(5);
    expect(withOff.capacity.value).toBe(9.6);
  });

  it('un jour off réduit la capacité sans ajouter de point', () => {
    const load = computeWeekLoad(input({ items: [], daysOff: ['2026-12-14', '2026-12-15'] }));
    expect(load.points).toBe(0);
    expect(load.capacity.availableDays).toBe(3);
  });
});

describe('computeWeekLoad : capacité et niveau (CA3, CA4, CA5, CA6)', () => {
  const ten = [personal('x', 'todo', 5), personal('y', 'todo', 5)];

  it('CA4 : seuil 20 -> 50 % vert, seuil 8 -> 125 % rouge', () => {
    const generous = computeWeekLoad(input({ threshold: 20, items: ten }));
    expect(generous.level).toBe('green');
    expect(generous.ratio).toBe(0.5);
    const strict = computeWeekLoad(input({ threshold: 8, items: ten }));
    expect(strict.level).toBe('red');
    expect(strict.ratio).toBe(1.25);
  });

  it('CA4 : seuil par défaut 12 des réglages', () => {
    const load = computeWeekLoad(input({ threshold: DEFAULT_USER_SETTINGS.loadThreshold }));
    expect(load.capacity.threshold).toBe(12);
    expect(load.capacity.value).toBe(12);
  });

  it.each([
    [0, 'green'],
    [8, 'green'],
    [9, 'amber'],
    [12, 'amber'],
    [13, 'red'],
  ])('CA5 : %i point(s) sur capacité 12 -> %s', (points, level) => {
    const items = points === 0 ? [] : [personal('p', 'todo', points)];
    expect(computeWeekLoad(input({ items })).level).toBe(level);
  });

  it.each([
    [6, 'green'],
    [7, 'amber'],
    [9, 'amber'],
    [10, 'red'],
  ])('CA5 : %i point(s) sur capacité 9,6 -> %s', (points, level) => {
    const load = computeWeekLoad(
      input({ daysOff: ['2026-12-16'], items: [personal('p', 'todo', points)] }),
    );
    expect(load.capacity.value).toBe(9.6);
    expect(load.level).toBe(level);
  });

  it('CA6 : tous les jours off, 0 point -> vert, ratio null', () => {
    const load = computeWeekLoad(input({ daysOff: WEEK.slice(0, 5) }));
    expect(load.capacity.value).toBe(0);
    expect(load.level).toBe('green');
    expect(load.ratio).toBeNull();
  });

  it('CA6 : tous les jours off, points > 0 -> rouge, ratio null, JSON sans NaN/Infinity', () => {
    const load = computeWeekLoad(
      input({ daysOff: WEEK.slice(0, 5), items: [personal('p', 'todo', 1)] }),
    );
    expect(load.level).toBe('red');
    expect(load.ratio).toBeNull();
    expect(JSON.parse(JSON.stringify(load))).toEqual(load);
  });

  it('CA6 : aucun jour ouvré, même résultat', () => {
    const empty = computeWeekLoad(input({ workingWeekdays: [] }));
    expect(empty.level).toBe('green');
    expect(empty.ratio).toBeNull();
    const loaded = computeWeekLoad(
      input({ workingWeekdays: [], items: [personal('p', 'sport', 2)] }),
    );
    expect(loaded.level).toBe('red');
    expect(loaded.ratio).toBeNull();
  });

  it('expose le ratio sans arrondi, sans influence sur le niveau', () => {
    const load = computeWeekLoad(input({ items: [personal('p', 'todo', 8)] }));
    expect(load.ratio).toBeCloseTo(8 / 12, 12);
    expect(load.level).toBe('green');
  });
});

describe('computeWeekLoad : raisons', () => {
  it('liste day-off par date croissante puis zero-point-item dans l’ordre d’entrée', () => {
    const load = computeWeekLoad(
      input({
        daysOff: ['2026-12-17', '2026-12-15', '2026-12-19'],
        items: CA2_ITEMS,
      }),
    );
    expect(load.reasons).toEqual([
      { code: 'day-off', date: '2026-12-15' },
      { code: 'day-off', date: '2026-12-17' },
      { code: 'zero-point-item', itemId: 'tache' },
      { code: 'zero-point-item', itemId: 'sport' },
    ]);
  });

  it('signale all-days-off avant les day-off quand tout est off', () => {
    const load = computeWeekLoad(input({ daysOff: WEEK.slice(0, 5) }));
    expect(load.reasons).toEqual([
      { code: 'all-days-off' },
      ...WEEK.slice(0, 5).map((date) => ({ code: 'day-off', date })),
    ]);
  });

  it('signale no-working-day sans day-off quand aucun jour n’est ouvré', () => {
    const load = computeWeekLoad(input({ workingWeekdays: [], daysOff: ['2026-12-14'] }));
    expect(load.reasons).toEqual([{ code: 'no-working-day' }]);
  });

  it('place le motif de capacité avant les zero-point-item', () => {
    const load = computeWeekLoad(
      input({ daysOff: WEEK.slice(0, 5), items: [personal('z', 'todo', 0)] }),
    );
    expect(load.reasons[0]).toEqual({ code: 'all-days-off' });
    expect(load.reasons[load.reasons.length - 1]).toEqual({ code: 'zero-point-item', itemId: 'z' });
  });

  it('ne signale ni les jours off de week-end ni ceux hors semaine', () => {
    const load = computeWeekLoad(input({ daysOff: ['2026-12-19', '2026-12-28'] }));
    expect(load.reasons).toEqual([]);
  });

  it('un événement externe de 0 minute n’est pas un zero-point-item perso mais compte 0', () => {
    const load = computeWeekLoad(
      input({ items: [external('flash', '2026-12-15T10:00:00Z', '2026-12-15T10:00:00Z')] }),
    );
    expect(load.externalPoints).toBe(0);
    expect(load.points).toBe(0);
  });
});

describe('computeWeekLoad : pureté', () => {
  it('ne mute pas ses entrées gelées en profondeur et est idempotente', () => {
    const frozen = deepFreeze(
      input({ items: CA2_ITEMS.map((i) => ({ ...i })), daysOff: ['2026-12-15'] }),
    );
    const first = computeWeekLoad(frozen);
    const second = computeWeekLoad(frozen);
    expect(second).toEqual(first);
  });

  it('est indépendante de l’ordre des éléments, des jours et des jours off', () => {
    const base = computeWeekLoad(
      input({ items: CA2_ITEMS, daysOff: ['2026-12-15', '2026-12-17'] }),
    );
    const shuffled = computeWeekLoad(
      input({
        items: [...CA2_ITEMS].reverse(),
        weekDays: [...WEEK].reverse(),
        daysOff: ['2026-12-17', '2026-12-15'],
      }),
    );
    expect({ ...shuffled, reasons: undefined }).toEqual({ ...base, reasons: undefined });
    expect(shuffled.reasons.filter((r) => r.code === 'day-off')).toEqual(
      base.reasons.filter((r) => r.code === 'day-off'),
    );
  });

  it('est sérialisable en JSON sans perte', () => {
    const load = computeWeekLoad(input({ items: CA2_ITEMS, daysOff: ['2026-12-16'] }));
    expect(JSON.parse(JSON.stringify(load))).toEqual(load);
    expect(Object.values(load).every((v) => v !== undefined)).toBe(true);
  });
});

describe('computeWeekLoad : erreurs', () => {
  it('propage les erreurs typées des fonctions appelées', () => {
    expect(codeOf(() => computeWeekLoad(input({ threshold: 0 })))).toBe('invalid-threshold');
    expect(codeOf(() => computeWeekLoad(input({ weekDays: ['nope'] })))).toBe('invalid-date');
    expect(codeOf(() => computeWeekLoad(input({ items: [personal('p', 'todo', -1)] })))).toBe(
      'invalid-points',
    );
    expect(
      codeOf(() =>
        computeWeekLoad(
          input({ items: [external('e', '2026-12-15T10:00:00Z', '2026-12-15T09:00:00Z')] }),
        ),
      ),
    ).toBe('invalid-duration');
    expect(
      codeOf(() =>
        computeWeekLoad(input({ items: [external('e', 'nope', '2026-12-15T09:00:00Z')] })),
      ),
    ).toBe('invalid-instant');
  });
});

describe('computeWeekLoad : éléments inconnus et sommes', () => {
  it('rejette un type d’élément hors LOAD_ITEM_TYPES avec invalid-item', () => {
    const item = { kind: 'personal', id: 'x', type: 'meeting', points: 1 } as unknown as LoadItem;
    expect(codeOf(() => computeWeekLoad(input({ items: [item] })))).toBe('invalid-item');
  });

  it('rejette un kind inconnu avec invalid-item', () => {
    const item = { kind: 'other', id: 'x', points: 1 } as unknown as LoadItem;
    expect(codeOf(() => computeWeekLoad(input({ items: [item] })))).toBe('invalid-item');
  });

  it('rejette une somme perso hors entiers sûrs avec unsafe-arithmetic', () => {
    const items = [
      personal('a', 'todo', Number.MAX_SAFE_INTEGER),
      personal('b', 'todo', Number.MAX_SAFE_INTEGER),
    ];
    expect(codeOf(() => computeWeekLoad(input({ items })))).toBe('unsafe-arithmetic');
  });

  it('rejette un total (perso + externe) hors entiers sûrs avec unsafe-arithmetic', () => {
    const items = [
      personal('a', 'todo', Number.MAX_SAFE_INTEGER),
      external('e', '2026-12-17T14:00:00Z', '2026-12-17T15:00:00Z'),
    ];
    expect(codeOf(() => computeWeekLoad(input({ items })))).toBe('unsafe-arithmetic');
  });
});
