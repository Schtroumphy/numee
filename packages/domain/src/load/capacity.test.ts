import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../settings.js';
import { computeWeekCapacity } from './capacity.js';
import { LoadInputError } from './errors.js';
import type { IsoWeekday } from './types.js';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof LoadInputError ? error.code : `autre:${String(error)}`;
  }
  return undefined;
}

// Semaine du lundi 2026-12-14 au dimanche 2026-12-20.
const WEEK = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
];

describe('computeWeekCapacity (CA3)', () => {
  it('vaut le seuil quand aucun jour ouvré n’est off (5 ouvrés, 0 off)', () => {
    expect(computeWeekCapacity({ weekDays: WEEK, daysOff: [], threshold: 12 })).toEqual({
      threshold: 12,
      workingDays: 5,
      availableDays: 5,
      value: 12,
    });
  });

  it('vaut 9,6 sans arrondi pour 5 ouvrés dont 1 off', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-16'],
      threshold: 12,
    });
    expect(capacity.workingDays).toBe(5);
    expect(capacity.availableDays).toBe(4);
    expect(capacity.value).toBe(9.6);
  });

  it('vaut 8 pour 3 ouvrés dont 1 off', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-15'],
      workingWeekdays: [1, 2, 3],
      threshold: 12,
    });
    expect(capacity.workingDays).toBe(3);
    expect(capacity.availableDays).toBe(2);
    expect(capacity.value).toBe(8);
  });

  it('vaut 0 quand les 5 jours ouvrés sont off', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: WEEK.slice(0, 5),
      threshold: 12,
    });
    expect(capacity).toEqual({ threshold: 12, workingDays: 5, availableDays: 0, value: 0 });
  });

  it('un jour off réduit la capacité proportionnellement au seuil', () => {
    const values = [0, 1, 2, 3, 4, 5].map(
      (off) =>
        computeWeekCapacity({ weekDays: WEEK, daysOff: WEEK.slice(0, off), threshold: 10 }).value,
    );
    expect(values).toEqual([10, 8, 6, 4, 2, 0]);
  });

  it('ignore les jours off de week-end (non ouvrés)', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-19', '2026-12-20'],
      threshold: 12,
    });
    expect(capacity.availableDays).toBe(5);
    expect(capacity.value).toBe(12);
  });

  it('ignore un jour off situé hors de la semaine', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-21', '2026-12-13'],
      threshold: 12,
    });
    expect(capacity.availableDays).toBe(5);
    expect(capacity.value).toBe(12);
  });

  it('déduplique daysOff (les doublons de weekDays sont rejetés)', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-16', '2026-12-16'],
      threshold: 12,
    });
    expect(capacity.workingDays).toBe(5);
    expect(capacity.availableDays).toBe(4);
    expect(capacity.value).toBe(9.6);
  });

  it('ne dépend pas de l’ordre des jours', () => {
    const shuffled = [WEEK[4], WEEK[0], WEEK[6], WEEK[2], WEEK[1], WEEK[5], WEEK[3]] as string[];
    expect(
      computeWeekCapacity({ weekDays: shuffled, daysOff: ['2026-12-18'], threshold: 12 }),
    ).toEqual(computeWeekCapacity({ weekDays: WEEK, daysOff: ['2026-12-18'], threshold: 12 }));
  });

  it('utilise le lundi au vendredi par défaut et accepte des jours ouvrés personnalisés', () => {
    const monToSat: IsoWeekday[] = [1, 2, 3, 4, 5, 6];
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-19'],
      workingWeekdays: monToSat,
      threshold: 12,
    });
    expect(capacity.workingDays).toBe(6);
    expect(capacity.availableDays).toBe(5);
    expect(capacity.value).toBe(10);
  });

  it('déduplique workingWeekdays', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: [],
      workingWeekdays: [1, 1, 2, 2],
      threshold: 12,
    });
    expect(capacity.workingDays).toBe(2);
  });

  it('rend 0 sans division par zéro quand aucun jour n’est ouvré', () => {
    for (const input of [
      { weekDays: WEEK, daysOff: [], workingWeekdays: [] as IsoWeekday[], threshold: 12 },
      { weekDays: [], daysOff: [], threshold: 12 },
      { weekDays: ['2026-12-19', '2026-12-20'], daysOff: [], threshold: 12 },
    ]) {
      const capacity = computeWeekCapacity(input);
      expect(capacity.workingDays).toBe(0);
      expect(capacity.availableDays).toBe(0);
      expect(capacity.value).toBe(0);
      expect(Number.isFinite(capacity.value)).toBe(true);
    }
  });

  it('utilise le seuil par défaut des réglages (CA4) : 12', () => {
    const capacity = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: [],
      threshold: DEFAULT_USER_SETTINGS.loadThreshold,
    });
    expect(capacity.value).toBe(12);
  });

  it('respecte un seuil propre à chaque utilisatrice (CA4)', () => {
    expect(computeWeekCapacity({ weekDays: WEEK, daysOff: [], threshold: 20 }).value).toBe(20);
    expect(computeWeekCapacity({ weekDays: WEEK, daysOff: [], threshold: 8 }).value).toBe(8);
  });

  it('ne mute pas ses entrées', () => {
    const weekDays = Object.freeze([...WEEK]);
    const daysOff = Object.freeze(['2026-12-16']);
    const workingWeekdays = Object.freeze([1, 2, 3, 4, 5] as IsoWeekday[]);
    expect(() =>
      computeWeekCapacity({ weekDays, daysOff, workingWeekdays, threshold: 12 }),
    ).not.toThrow();
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejette le seuil %s avec invalid-threshold',
    (threshold) => {
      expect(codeOf(() => computeWeekCapacity({ weekDays: WEEK, daysOff: [], threshold }))).toBe(
        'invalid-threshold',
      );
    },
  );

  it('rejette une date invalide dans weekDays ou daysOff (invalid-date)', () => {
    expect(
      codeOf(() => computeWeekCapacity({ weekDays: ['2026-02-30'], daysOff: [], threshold: 12 })),
    ).toBe('invalid-date');
    expect(
      codeOf(() => computeWeekCapacity({ weekDays: WEEK, daysOff: ['x'], threshold: 12 })),
    ).toBe('invalid-date');
  });

  it.each([0, 8, 1.5, -1, Number.NaN])(
    'rejette le jour ouvré %s avec invalid-weekday',
    (weekday) => {
      expect(
        codeOf(() =>
          computeWeekCapacity({
            weekDays: WEEK,
            daysOff: [],
            workingWeekdays: [1, weekday as IsoWeekday],
            threshold: 12,
          }),
        ),
      ).toBe('invalid-weekday');
    },
  );
});

describe('computeWeekCapacity : weekDays (fenêtre de 7 jours, dates distinctes)', () => {
  it('rejette une date en doublon avec invalid-week-days', () => {
    expect(
      codeOf(() =>
        computeWeekCapacity({ weekDays: [...WEEK, '2026-12-14'], daysOff: [], threshold: 12 }),
      ),
    ).toBe('invalid-week-days');
  });

  it('rejette des dates étalées sur plus de 7 jours avec invalid-week-days', () => {
    expect(
      codeOf(() =>
        computeWeekCapacity({ weekDays: ['2026-12-14', '2026-12-21'], daysOff: [], threshold: 12 }),
      ),
    ).toBe('invalid-week-days');
  });

  it('accepte 7 jours consécutifs, dans le désordre, et une liste vide', () => {
    expect(
      computeWeekCapacity({ weekDays: [...WEEK].reverse(), daysOff: [], threshold: 12 })
        .workingDays,
    ).toBe(5);
    expect(computeWeekCapacity({ weekDays: [], daysOff: [], threshold: 12 }).workingDays).toBe(0);
  });
});
