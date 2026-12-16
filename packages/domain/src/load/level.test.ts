import { describe, expect, it } from 'vitest';
import { LoadInputError } from './errors.js';
import { compareFill, fillRatio, levelFor } from './level.js';
import type { LoadLevel, WeekCapacity } from './types.js';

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

const CAP_100 = cap(100, 5, 5);
const CAP_12 = cap(12, 5, 5);
const CAP_9_6 = cap(12, 5, 4);

describe('levelFor (CA5)', () => {
  it.each<[number, LoadLevel]>([
    [0, 'green'],
    [69, 'green'],
    [70, 'amber'],
    [99, 'amber'],
    [100, 'amber'],
    [101, 'red'],
    [150, 'red'],
  ])('capacité 100 : %i point(s) -> %s', (points, level) => {
    expect(levelFor(points, CAP_100)).toBe(level);
  });

  it.each<[number, LoadLevel]>([
    [0, 'green'],
    [8, 'green'],
    [9, 'amber'],
    [12, 'amber'],
    [13, 'red'],
  ])('seuil 12 par défaut : %i point(s) -> %s', (points, level) => {
    expect(levelFor(points, CAP_12)).toBe(level);
  });

  it.each<[number, LoadLevel]>([
    [6, 'green'],
    [7, 'amber'],
    [9, 'amber'],
    [10, 'red'],
  ])('capacité 9,6 (un jour off sur 5) : %i point(s) -> %s', (points, level) => {
    expect(levelFor(points, CAP_9_6)).toBe(level);
  });

  it('CA4 : même score 10, seuil 20 -> vert, seuil 8 -> rouge', () => {
    expect(levelFor(10, cap(20, 5, 5))).toBe('green');
    expect(levelFor(10, cap(8, 5, 5))).toBe('red');
  });

  it('décide en entiers, sans dérive flottante, aux bornes exactes de 70 % et 100 %', () => {
    // 49 / 70 = 70 % pile : ambre ; 48 / 70 : vert.
    const cap70 = cap(70, 1, 1);
    expect(levelFor(48, cap70)).toBe('green');
    expect(levelFor(49, cap70)).toBe('amber');
    expect(levelFor(70, cap70)).toBe('amber');
    expect(levelFor(71, cap70)).toBe('red');
    // 7 / 10 = 70 % pile sur une capacité de 10.
    expect(levelFor(6, cap(10, 1, 1))).toBe('green');
    expect(levelFor(7, cap(10, 1, 1))).toBe('amber');
    // 100 % exact sur une capacité fractionnaire (3 × 7 ÷ 7).
    expect(levelFor(3, cap(3, 7, 7))).toBe('amber');
    expect(levelFor(4, cap(3, 7, 7))).toBe('red');
    // 6,72 est 70 % de 9,6 : 6 reste vert, 7 passe ambre.
    expect(levelFor(6, CAP_9_6)).toBe('green');
    expect(levelFor(7, CAP_9_6)).toBe('amber');
  });

  it('CA6 : capacité nulle, vert à 0 point, rouge au-delà, sans erreur', () => {
    const allOff = cap(12, 5, 0);
    const noWorkingDay = cap(12, 0, 0);
    for (const capacity of [allOff, noWorkingDay]) {
      expect(levelFor(0, capacity)).toBe('green');
      expect(levelFor(1, capacity)).toBe('red');
      expect(levelFor(100, capacity)).toBe('red');
    }
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejette des points invalides (%s) avec invalid-points',
    (points) => {
      expect(codeOf(() => levelFor(points, CAP_12))).toBe('invalid-points');
    },
  );

  it('rejette un produit entier non sûr avec unsafe-arithmetic', () => {
    expect(codeOf(() => levelFor(2 ** 50, CAP_12))).toBe('unsafe-arithmetic');
    expect(codeOf(() => levelFor(1, cap(2 ** 52, 5, 5)))).toBe('unsafe-arithmetic');
  });
});

describe('fillRatio (CA5, CA6)', () => {
  it('expose le pourcentage non arrondi (points / capacité)', () => {
    expect(fillRatio(9, CAP_12)).toBe(0.75);
    expect(fillRatio(8, CAP_12)).toBeCloseTo(0.6667, 4);
    expect(fillRatio(13, CAP_12)).toBeCloseTo(1.0833, 4);
    expect(fillRatio(6, CAP_9_6)).toBeCloseTo(0.625, 10);
    expect(fillRatio(7, CAP_9_6)).toBeCloseTo(0.7292, 4);
    expect(fillRatio(10, CAP_9_6)).toBeCloseTo(1.0417, 4);
    expect(fillRatio(10, cap(20, 5, 5))).toBe(0.5);
    expect(fillRatio(10, cap(8, 5, 5))).toBe(1.25);
    expect(fillRatio(0, CAP_12)).toBe(0);
  });

  it('rend null (jamais Infinity ni NaN) pour une capacité nulle', () => {
    expect(fillRatio(0, cap(12, 5, 0))).toBeNull();
    expect(fillRatio(7, cap(12, 5, 0))).toBeNull();
    expect(fillRatio(7, cap(12, 0, 0))).toBeNull();
  });

  it.each([-1, 0.5, Number.NaN])('rejette des points invalides (%s)', (points) => {
    expect(codeOf(() => fillRatio(points, CAP_12))).toBe('invalid-points');
  });
});

describe('compareFill (CA8)', () => {
  const side = (points: number, capacity: WeekCapacity) => ({ points, capacity });

  it('place la semaine la moins remplie en premier (négatif)', () => {
    expect(compareFill(side(3, CAP_12), side(6, CAP_12))).toBeLessThan(0);
    expect(compareFill(side(6, CAP_12), side(3, CAP_12))).toBeGreaterThan(0);
  });

  it('compare des pourcentages et non des points bruts', () => {
    // 5 / 12 = 41,7 % contre 3 / 4,8 = 62,5 % : la première est plus légère malgré plus de points.
    const small = cap(12, 5, 2);
    expect(compareFill(side(5, CAP_12), side(3, small))).toBeLessThan(0);
    expect(compareFill(side(3, small), side(5, CAP_12))).toBeGreaterThan(0);
  });

  it('rend 0 pour des remplissages égaux, même à capacités différentes', () => {
    expect(compareFill(side(6, CAP_12), side(5, cap(10, 5, 5)))).toBe(0);
    expect(compareFill(side(0, CAP_12), side(0, CAP_9_6))).toBe(0);
  });

  it('capacité nulle : score 0 vaut 0 %', () => {
    const zero = cap(12, 5, 0);
    expect(compareFill(side(0, zero), side(0, CAP_12))).toBe(0);
    expect(compareFill(side(0, zero), side(1, CAP_12))).toBeLessThan(0);
    expect(compareFill(side(1, CAP_12), side(0, zero))).toBeGreaterThan(0);
  });

  it('capacité nulle : score > 0 est plus chargé que toute capacité non nulle', () => {
    const zero = cap(12, 5, 0);
    expect(compareFill(side(1, zero), side(1000, CAP_12))).toBeGreaterThan(0);
    expect(compareFill(side(1000, CAP_12), side(1, zero))).toBeLessThan(0);
    expect(compareFill(side(1, zero), side(0, CAP_12))).toBeGreaterThan(0);
  });

  it('deux capacités nulles à score > 0 sont égales ; avec 0 point aussi', () => {
    const zero = cap(12, 5, 0);
    const none = cap(12, 0, 0);
    expect(compareFill(side(3, zero), side(7, none))).toBe(0);
    expect(compareFill(side(0, zero), side(0, none))).toBe(0);
    expect(compareFill(side(0, zero), side(2, none))).toBeLessThan(0);
  });

  it('est antisymétrique et transitive sur un jeu de cas', () => {
    const sample = [
      side(0, CAP_12),
      side(3, CAP_12),
      side(6, CAP_9_6),
      side(9, CAP_12),
      side(13, CAP_12),
      side(2, cap(12, 5, 2)),
      side(0, cap(12, 5, 0)),
      side(4, cap(12, 5, 0)),
      side(5, cap(12, 0, 0)),
    ];
    const sign = (n: number) => Math.sign(n);
    for (const a of sample) {
      for (const b of sample) {
        expect(sign(compareFill(a, b))).toBe(-sign(compareFill(b, a)) || 0);
        for (const c of sample) {
          if (compareFill(a, b) <= 0 && compareFill(b, c) <= 0) {
            expect(compareFill(a, c)).toBeLessThanOrEqual(0);
          }
        }
      }
    }
    const sorted = [...sample].sort(compareFill);
    for (let i = 1; i < sorted.length; i += 1) {
      expect(
        compareFill(sorted[i - 1] as (typeof sample)[number], sorted[i] as (typeof sample)[number]),
      ).toBeLessThanOrEqual(0);
    }
  });
});

describe('cohérence de WeekCapacity (levelFor, fillRatio, compareFill)', () => {
  const bad: [string, WeekCapacity, string][] = [
    ['seuil nul', { ...CAP_12, threshold: 0 }, 'invalid-threshold'],
    ['seuil non entier', { ...CAP_12, threshold: 1.5 }, 'invalid-threshold'],
    ['jours ouvrés non entiers', { ...CAP_12, workingDays: 4.5 }, 'invalid-capacity'],
    ['jours disponibles non entiers', { ...CAP_12, availableDays: 2.5 }, 'invalid-capacity'],
    ['jours disponibles négatifs', { ...CAP_12, availableDays: -1 }, 'invalid-capacity'],
    ['plus de jours disponibles que d’ouvrés', { ...CAP_12, availableDays: 6 }, 'invalid-capacity'],
    ['valeur incohérente', { ...CAP_12, value: 11 }, 'invalid-capacity'],
    ['valeur non nulle sans jour disponible', { ...cap(12, 5, 0), value: 3 }, 'invalid-capacity'],
    ['NaN', { ...CAP_12, workingDays: Number.NaN }, 'invalid-capacity'],
  ];

  it.each(bad)('levelFor rejette : %s', (_name, capacity, code) => {
    expect(codeOf(() => levelFor(1, capacity))).toBe(code);
  });

  it.each(bad)('fillRatio rejette : %s', (_name, capacity, code) => {
    expect(codeOf(() => fillRatio(1, capacity))).toBe(code);
  });

  it.each(bad)('compareFill rejette (côté a puis b) : %s', (_name, capacity, code) => {
    expect(
      codeOf(() => compareFill({ points: 1, capacity }, { points: 1, capacity: CAP_12 })),
    ).toBe(code);
    expect(
      codeOf(() => compareFill({ points: 1, capacity: CAP_12 }, { points: 1, capacity })),
    ).toBe(code);
  });

  it('accepte une capacité sans jour ouvré (0/0, valeur 0)', () => {
    expect(levelFor(0, cap(12, 0, 0))).toBe('green');
  });
});
