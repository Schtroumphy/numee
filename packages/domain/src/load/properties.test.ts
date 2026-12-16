import { describe, expect, it } from 'vitest';
import { computeWeekCapacity } from './capacity.js';
import { levelFor } from './level.js';
import { LOAD_LEVELS, type LoadItem, type LoadLevel, type WeekCapacity } from './types.js';
import { computeWeekLoad } from './week.js';

const rank = (level: LoadLevel): number => LOAD_LEVELS.indexOf(level);

const WEEK = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
];

const CAPACITIES: WeekCapacity[] = [
  { threshold: 100, workingDays: 5, availableDays: 5, value: 100 },
  { threshold: 12, workingDays: 5, availableDays: 5, value: 12 },
  { threshold: 12, workingDays: 5, availableDays: 4, value: 9.6 },
  { threshold: 12, workingDays: 3, availableDays: 2, value: 8 },
  { threshold: 7, workingDays: 5, availableDays: 1, value: 1.4 },
  { threshold: 12, workingDays: 5, availableDays: 0, value: 0 },
  { threshold: 12, workingDays: 0, availableDays: 0, value: 0 },
];

describe('propriétés : monotonie', () => {
  it('levelFor ne diminue jamais quand les points augmentent (0 à 40, toutes capacités)', () => {
    for (const capacity of CAPACITIES) {
      let previous = 0;
      for (let points = 0; points <= 40; points += 1) {
        const current = rank(levelFor(points, capacity));
        expect(current).toBeGreaterThanOrEqual(previous);
        previous = current;
      }
    }
  });

  it('ajouter un élément ne diminue jamais le niveau de la semaine', () => {
    for (const offDays of [[], ['2026-12-16'], WEEK.slice(0, 5)]) {
      const items: LoadItem[] = [];
      let previous = rank(
        computeWeekLoad({ weekDays: WEEK, daysOff: offDays, threshold: 12, items }).level,
      );
      for (let i = 0; i < 15; i += 1) {
        items.push({ kind: 'personal', id: `i${i}`, type: 'todo', points: i % 6 });
        const level = rank(
          computeWeekLoad({ weekDays: WEEK, daysOff: offDays, threshold: 12, items: [...items] })
            .level,
        );
        expect(level).toBeGreaterThanOrEqual(previous);
        previous = level;
      }
    }
  });

  it('le niveau ne s’aggrave jamais quand le seuil augmente', () => {
    for (const points of [0, 1, 5, 12, 30]) {
      let previous = rank('red');
      for (let threshold = 1; threshold <= 60; threshold += 1) {
        const capacity = computeWeekCapacity({ weekDays: WEEK, daysOff: [], threshold });
        const current = rank(levelFor(points, capacity));
        expect(current).toBeLessThanOrEqual(previous);
        previous = current;
      }
    }
  });

  it('la capacité croît avec le nombre de jours disponibles', () => {
    let previous = -1;
    for (let off = 5; off >= 0; off -= 1) {
      const { value } = computeWeekCapacity({
        weekDays: WEEK,
        daysOff: WEEK.slice(0, off),
        threshold: 12,
      });
      expect(value).toBeGreaterThan(previous);
      previous = value;
    }
  });
});

describe('propriétés : idempotence et indépendance à l’ordre', () => {
  const items: LoadItem[] = [
    { kind: 'personal', id: 'a', type: 'appointment', points: 2 },
    { kind: 'personal', id: 'b', type: 'sport', points: 0 },
    { kind: 'external', id: 'c', startsAt: '2026-12-15T08:00:00Z', endsAt: '2026-12-15T13:00:00Z' },
    { kind: 'personal', id: 'd', type: 'outing', points: 5 },
  ];

  it('deux appels identiques donnent des résultats égaux', () => {
    const input = { weekDays: WEEK, daysOff: ['2026-12-16'], threshold: 12, items };
    expect(computeWeekLoad(input)).toEqual(computeWeekLoad(input));
  });

  it('toutes les permutations des éléments donnent le même score, le même niveau et le même ratio', () => {
    const permutations = (list: LoadItem[]): LoadItem[][] =>
      list.length <= 1
        ? [list]
        : list.flatMap((item, i) =>
            permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [
              item,
              ...rest,
            ]),
          );
    const reference = computeWeekLoad({ weekDays: WEEK, daysOff: [], threshold: 12, items });
    for (const permuted of permutations(items)) {
      const load = computeWeekLoad({ weekDays: WEEK, daysOff: [], threshold: 12, items: permuted });
      expect(load.points).toBe(reference.points);
      expect(load.level).toBe(reference.level);
      expect(load.ratio).toBe(reference.ratio);
      expect(load.byType).toEqual(reference.byType);
    }
  });

  it('l’ordre de weekDays et de daysOff est sans effet sur la capacité', () => {
    const forward = computeWeekCapacity({
      weekDays: WEEK,
      daysOff: ['2026-12-15', '2026-12-17'],
      threshold: 12,
    });
    const backward = computeWeekCapacity({
      weekDays: [...WEEK].reverse(),
      daysOff: ['2026-12-17', '2026-12-15'],
      threshold: 12,
    });
    expect(backward).toEqual(forward);
  });
});
