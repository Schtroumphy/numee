import { describe, expect, it } from 'vitest';
import { LoadInputError } from './errors.js';
import { proposeMove } from './move.js';
import type { MonthWeek, WeekCapacity } from './types.js';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof LoadInputError ? error.code : `autre:${String(error)}`;
  }
  return undefined;
}

function cap(threshold: number, workingDays: number, availableDays: number): WeekCapacity {
  return {
    threshold,
    workingDays,
    availableDays,
    value: workingDays === 0 ? 0 : (threshold * availableDays) / workingDays,
  };
}

const FULL = cap(12, 5, 5);
const ZERO = cap(12, 5, 0);

const week = (weekStart: string, points: number, capacity: WeekCapacity = FULL): MonthWeek => ({
  weekStart,
  points,
  capacity,
});

describe('proposeMove (CA8)', () => {
  it('propose la semaine la plus légère du mois', () => {
    const weeks = [
      week('2026-12-07', 10),
      week('2026-12-14', 13),
      week('2026-12-21', 3),
      week('2026-12-28', 5),
    ];
    expect(proposeMove('2026-12-14', weeks)).toEqual({
      toWeekStart: '2026-12-21',
      fillRatio: 0.25,
      level: 'green',
    });
  });

  it('ne propose jamais la semaine en alerte, même si elle est la plus légère', () => {
    const weeks = [week('2026-12-07', 9), week('2026-12-14', 0), week('2026-12-21', 12)];
    expect(proposeMove('2026-12-14', weeks)?.toWeekStart).toBe('2026-12-07');
  });

  it('compare des pourcentages de remplissage, pas des points bruts', () => {
    // 5 / 12 = 41,7 % contre 3 / 4,8 = 62,5 % : la première est plus légère malgré plus de points.
    const weeks = [week('2026-12-07', 3, cap(12, 5, 2)), week('2026-12-21', 5, FULL)];
    expect(proposeMove('2026-12-14', weeks)?.toWeekStart).toBe('2026-12-21');
  });

  it('égalité : la plus proche dans le temps de la semaine en alerte', () => {
    const weeks = [week('2026-12-07', 3), week('2026-12-21', 6), week('2026-12-28', 3)];
    // alerte 2026-12-21 : 12-07 est à 14 jours, 12-28 à 7 jours.
    expect(proposeMove('2026-12-21', weeks)?.toWeekStart).toBe('2026-12-28');
    const before = [week('2026-11-30', 3), week('2026-12-07', 3), week('2026-12-21', 9)];
    expect(proposeMove('2026-12-21', before)?.toWeekStart).toBe('2026-12-07');
  });

  it('égalité de remplissage à capacités différentes, puis de proximité : la plus tôt', () => {
    const weeks = [
      week('2026-12-21', 6, FULL),
      week('2026-12-07', 6, FULL),
      week('2026-12-14', 12),
    ];
    // alerte 2026-12-14 : 12-07 et 12-21 sont toutes deux à 7 jours, à 50 % : la plus tôt.
    expect(proposeMove('2026-12-14', weeks)?.toWeekStart).toBe('2026-12-07');
    const mixed = [
      week('2026-12-21', 5, cap(10, 5, 5)),
      week('2026-12-07', 6, FULL),
      week('2026-12-14', 12),
    ];
    expect(proposeMove('2026-12-14', mixed)?.toWeekStart).toBe('2026-12-07');
  });

  it('toutes les autres semaines rouges : la plus légère des rouges est proposée', () => {
    const weeks = [week('2026-12-07', 20), week('2026-12-14', 13), week('2026-12-21', 15)];
    const proposal = proposeMove('2026-12-14', weeks);
    expect(proposal).toEqual({
      toWeekStart: '2026-12-21',
      fillRatio: 15 / 12,
      level: 'red',
    });
  });

  it('aucune autre semaine : null', () => {
    expect(proposeMove('2026-12-14', [week('2026-12-14', 13)])).toBeNull();
    expect(proposeMove('2026-12-14', [])).toBeNull();
  });

  it('accepte une semaine en alerte absente de la liste', () => {
    const weeks = [week('2026-12-21', 4), week('2026-12-28', 2)];
    expect(proposeMove('2026-12-14', weeks)?.toWeekStart).toBe('2026-12-28');
  });

  it('capacité nulle et 0 point compte 0 % (fillRatio null, vert)', () => {
    const weeks = [week('2026-12-07', 1), week('2026-12-21', 0, ZERO), week('2026-12-14', 13)];
    expect(proposeMove('2026-12-14', weeks)).toEqual({
      toWeekStart: '2026-12-21',
      fillRatio: null,
      level: 'green',
    });
  });

  it('capacité nulle et points > 0 compte comme la plus chargée', () => {
    const weeks = [week('2026-12-07', 40), week('2026-12-21', 1, ZERO), week('2026-12-14', 13)];
    const proposal = proposeMove('2026-12-14', weeks);
    expect(proposal?.toWeekStart).toBe('2026-12-07');
    expect(proposal?.level).toBe('red');
  });

  it('seule semaine candidate à capacité nulle chargée : elle est quand même proposée', () => {
    const proposal = proposeMove('2026-12-14', [
      week('2026-12-21', 2, ZERO),
      week('2026-12-14', 13),
    ]);
    expect(proposal).toEqual({ toWeekStart: '2026-12-21', fillRatio: null, level: 'red' });
  });

  it('deux semaines à capacité nulle chargée : départage par proximité', () => {
    const weeks = [
      week('2026-11-30', 2, ZERO),
      week('2026-12-21', 9, ZERO),
      week('2026-12-14', 13),
    ];
    expect(proposeMove('2026-12-14', weeks)?.toWeekStart).toBe('2026-12-21');
  });

  it('reflète le niveau actuel de la semaine d’arrivée (ambre aux bornes)', () => {
    expect(proposeMove('2026-12-14', [week('2026-12-21', 9)])?.level).toBe('amber');
    expect(proposeMove('2026-12-14', [week('2026-12-21', 12)])?.level).toBe('amber');
    expect(proposeMove('2026-12-14', [week('2026-12-21', 8)])?.level).toBe('green');
  });

  it('est indépendante de l’ordre des semaines et ne mute pas l’entrée', () => {
    const weeks = Object.freeze(
      [week('2026-12-07', 10), week('2026-12-21', 3), week('2026-12-28', 5)].map((x) =>
        Object.freeze(x),
      ),
    );
    const reversed = Object.freeze([...weeks].reverse());
    expect(proposeMove('2026-12-14', weeks)).toEqual(proposeMove('2026-12-14', reversed));
    expect(proposeMove('2026-12-14', weeks)).toEqual(proposeMove('2026-12-14', weeks));
  });

  it('rejette deux semaines au même weekStart (duplicate-week)', () => {
    expect(
      codeOf(() => proposeMove('2026-12-14', [week('2026-12-21', 1), week('2026-12-21', 2)])),
    ).toBe('duplicate-week');
  });

  it('rejette dates et points invalides', () => {
    expect(codeOf(() => proposeMove('nope', [week('2026-12-21', 1)]))).toBe('invalid-date');
    expect(codeOf(() => proposeMove('2026-12-14', [week('2026-02-30', 1)]))).toBe('invalid-date');
    expect(codeOf(() => proposeMove('2026-12-14', [week('2026-12-21', -1)]))).toBe(
      'invalid-points',
    );
    expect(codeOf(() => proposeMove('2026-12-14', [week('2026-12-21', 1.5)]))).toBe(
      'invalid-points',
    );
  });
});
