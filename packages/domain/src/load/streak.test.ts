import { describe, expect, it } from 'vitest';
import { LoadInputError } from './errors.js';
import { crossedIntoRed, findRedChainAlerts } from './streak.js';
import { LOAD_LEVELS, type LoadLevel, type WeekLevel } from './types.js';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof LoadInputError ? error.code : `autre:${String(error)}`;
  }
  return undefined;
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const R: LoadLevel = 'red';
const A: LoadLevel = 'amber';
const V: LoadLevel = 'green';

/** Suite de semaines consécutives à partir du lundi 2026-12-14. */
function consecutive(levels: LoadLevel[], start = '2026-12-14'): WeekLevel[] {
  return levels.map((level, i) => ({ weekStart: addDays(start, i * 7), level }));
}

/** Dates des semaines portant une alerte, pour des niveaux consécutifs. */
function alertWeeks(levels: LoadLevel[]): string[] {
  return findRedChainAlerts(consecutive(levels)).map((alert) => alert.weekStart);
}

describe('findRedChainAlerts (CA7)', () => {
  const w = (i: number) => addDays('2026-12-14', i * 7);

  it('[R, R] -> alerte sur la 2e', () => {
    expect(findRedChainAlerts(consecutive([R, R]))).toEqual([
      { weekStart: w(1), previousWeekStart: w(0) },
    ]);
  });

  it('[R, R, V] -> alerte sur la 2e seulement', () => {
    expect(alertWeeks([R, R, V])).toEqual([w(1)]);
  });

  it('[R, V, R] -> aucune alerte', () => {
    expect(alertWeeks([R, V, R])).toEqual([]);
  });

  it('[R] -> aucune alerte', () => {
    expect(alertWeeks([R])).toEqual([]);
  });

  it('[A, R] et [R, A] -> aucune alerte', () => {
    expect(alertWeeks([A, R])).toEqual([]);
    expect(alertWeeks([R, A])).toEqual([]);
  });

  it('[R, R, R] -> alertes sur la 2e et la 3e', () => {
    expect(findRedChainAlerts(consecutive([R, R, R]))).toEqual([
      { weekStart: w(1), previousWeekStart: w(0) },
      { weekStart: w(2), previousWeekStart: w(1) },
    ]);
  });

  it('[R, R, V, R, R] -> alertes sur la 2e et la 5e', () => {
    expect(alertWeeks([R, R, V, R, R])).toEqual([w(1), w(4)]);
  });

  it('une suite vide ne donne aucune alerte', () => {
    expect(findRedChainAlerts([])).toEqual([]);
  });

  it('aucune alerte sans rouge, quel que soit le reste', () => {
    expect(alertWeeks([V, V, A, A, V])).toEqual([]);
  });

  it('une semaine absente interrompt l’enchaînement (trou de 14 jours)', () => {
    const weeks: WeekLevel[] = [
      { weekStart: '2026-12-14', level: R },
      { weekStart: '2026-12-28', level: R },
    ];
    expect(findRedChainAlerts(weeks)).toEqual([]);
  });

  it('n’accepte que des semaines à exactement 7 jours d’écart', () => {
    expect(
      findRedChainAlerts([
        { weekStart: '2026-12-14', level: R },
        { weekStart: '2026-12-20', level: R },
      ]),
    ).toEqual([]);
    expect(
      findRedChainAlerts([
        { weekStart: '2026-12-14', level: R },
        { weekStart: '2026-12-22', level: R },
      ]),
    ).toEqual([]);
  });

  it('la chaîne enjambe les mois et l’année', () => {
    const weeks: WeekLevel[] = [
      { weekStart: '2026-12-21', level: R },
      { weekStart: '2026-12-28', level: R },
      { weekStart: '2027-01-04', level: R },
    ];
    expect(findRedChainAlerts(weeks)).toEqual([
      { weekStart: '2026-12-28', previousWeekStart: '2026-12-21' },
      { weekStart: '2027-01-04', previousWeekStart: '2026-12-28' },
    ]);
  });

  it('reprend une chaîne après un trou', () => {
    const weeks: WeekLevel[] = [
      { weekStart: '2026-12-14', level: R },
      { weekStart: '2026-12-21', level: R },
      { weekStart: '2027-01-11', level: R },
      { weekStart: '2027-01-18', level: R },
    ];
    expect(findRedChainAlerts(weeks).map((a) => a.weekStart)).toEqual(['2026-12-21', '2027-01-18']);
  });

  it('ne mute pas l’entrée et reste idempotente', () => {
    const weeks = Object.freeze(consecutive([R, R, V, R, R]).map((x) => Object.freeze(x)));
    expect(findRedChainAlerts(weeks)).toEqual(findRedChainAlerts(weeks));
  });

  it('rejette une suite non strictement croissante avec unordered-weeks', () => {
    expect(
      codeOf(() =>
        findRedChainAlerts([
          { weekStart: '2026-12-21', level: R },
          { weekStart: '2026-12-14', level: R },
        ]),
      ),
    ).toBe('unordered-weeks');
    expect(
      codeOf(() =>
        findRedChainAlerts([
          { weekStart: '2026-12-14', level: R },
          { weekStart: '2026-12-14', level: R },
        ]),
      ),
    ).toBe('unordered-weeks');
    expect(
      codeOf(() =>
        findRedChainAlerts([
          { weekStart: '2026-12-14', level: R },
          { weekStart: '2026-12-21', level: V },
          { weekStart: '2026-12-21', level: R },
        ]),
      ),
    ).toBe('unordered-weeks');
  });

  it('rejette une date invalide avec invalid-date', () => {
    expect(codeOf(() => findRedChainAlerts([{ weekStart: '2026-02-30', level: R }]))).toBe(
      'invalid-date',
    );
    expect(
      codeOf(() =>
        findRedChainAlerts([
          { weekStart: '2026-12-14', level: R },
          { weekStart: 'bientôt', level: R },
        ]),
      ),
    ).toBe('invalid-date');
  });
});

describe('crossedIntoRed', () => {
  it.each(
    LOAD_LEVELS.flatMap((before) =>
      LOAD_LEVELS.map((after) => [before, after, before !== 'red' && after === 'red'] as const),
    ),
  )('%s -> %s : %s', (before, after, expected) => {
    expect(crossedIntoRed(before, after)).toBe(expected);
  });
});
