// Scénarios de bout en bout CA1 à CA8, uniquement via la surface publique du domaine de charge.
import { describe, expect, it } from 'vitest';
import {
  computeWeekLoad,
  externalEventPoints,
  findRedChainAlerts,
  itemPoints,
  proposeMove,
  type LoadItem,
  type LoadLevel,
  type MonthWeek,
  type WeekLevel,
  type WeekLoad,
} from './index.js';

const WEEK = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
];

function loadOf(points: number, threshold = 12, daysOff: string[] = []): WeekLoad {
  const items: LoadItem[] =
    points === 0 ? [] : [{ kind: 'personal', id: 'p', type: 'todo', points }];
  return computeWeekLoad({ weekDays: WEEK, daysOff, threshold, items });
}

describe('CA1 : points d’un élément', () => {
  it('un perso rapporte ses points quel que soit le type', () => {
    expect(itemPoints({ kind: 'personal', id: '1', type: 'sport', points: 0 })).toBe(0);
    expect(itemPoints({ kind: 'personal', id: '2', type: 'appointment', points: 3 })).toBe(3);
  });

  it('un événement externe rapporte 1 point par tranche de 2 h entamée', () => {
    const start = '2026-12-16T08:00:00Z';
    const endAfter = (minutes: number) =>
      new Date(Date.UTC(2026, 11, 16, 8, 0) + minutes * 60_000).toISOString();
    const table: Array<[number, number]> = [
      [0, 0],
      [1, 1],
      [60, 1],
      [120, 1],
      [121, 2],
      [240, 2],
      [241, 3],
      [360, 3],
    ];
    for (const [minutes, points] of table) {
      expect(externalEventPoints(start, endAfter(minutes))).toBe(points);
    }
  });
});

describe('CA2 : score d’une semaine', () => {
  it('1 + 2 + 0 + 0 + 2 = 5', () => {
    const load = computeWeekLoad({
      weekDays: WEEK,
      daysOff: [],
      threshold: 12,
      items: [
        { kind: 'personal', id: 'a', type: 'appointment', points: 1 },
        { kind: 'personal', id: 'b', type: 'outing', points: 2 },
        { kind: 'personal', id: 'c', type: 'todo', points: 0 },
        { kind: 'personal', id: 'd', type: 'sport', points: 0 },
        {
          kind: 'external',
          id: 'e',
          startsAt: '2026-12-16T09:00:00Z',
          endsAt: '2026-12-16T12:00:00Z',
        },
      ],
    });
    expect(load.points).toBe(5);
  });

  it('une semaine sans élément vaut 0', () => {
    expect(loadOf(0).points).toBe(0);
  });
});

describe('CA3 à CA6 : capacité, seuil, niveaux', () => {
  it('capacité 12 puis 9,6 avec un jour off, et un jour off n’ajoute aucun point', () => {
    expect(loadOf(0).capacity.value).toBe(12);
    const off = loadOf(0, 12, ['2026-12-16']);
    expect(off.capacity.value).toBe(9.6);
    expect(off.points).toBe(0);
  });

  it('CA4 : même score 10, seuil 20 -> vert 50 %, seuil 8 -> rouge 125 %', () => {
    const first = loadOf(10, 20);
    expect([first.level, first.ratio]).toEqual(['green', 0.5]);
    const second = loadOf(10, 8);
    expect([second.level, second.ratio]).toEqual(['red', 1.25]);
  });

  it('CA5 : bornes sur capacité 12 et 9,6', () => {
    const levels = (points: number[], daysOff: string[] = []): LoadLevel[] =>
      points.map((p) => loadOf(p, 12, daysOff).level);
    expect(levels([0, 8, 9, 12, 13])).toEqual(['green', 'green', 'amber', 'amber', 'red']);
    expect(levels([6, 7, 9, 10], ['2026-12-16'])).toEqual(['green', 'amber', 'amber', 'red']);
  });

  it('CA5 : bornes sur capacité 100', () => {
    const levels = [69, 70, 100, 101].map((p) => loadOf(p, 100).level);
    expect(levels).toEqual(['green', 'amber', 'amber', 'red']);
  });

  it('CA6 : capacité nulle, vert à 0 et rouge au-delà, pourcentage absent', () => {
    const off = WEEK.slice(0, 5);
    const empty = loadOf(0, 12, off);
    expect([empty.level, empty.ratio]).toEqual(['green', null]);
    const loaded = loadOf(1, 12, off);
    expect([loaded.level, loaded.ratio]).toEqual(['red', null]);
  });
});

describe('CA7 : alerte d’enchaînement via les niveaux calculés', () => {
  it('deux semaines rouges adjacentes lèvent l’alerte sur la seconde', () => {
    const weeks: WeekLevel[] = [
      { weekStart: '2026-12-14', level: loadOf(13).level },
      { weekStart: '2026-12-21', level: loadOf(20).level },
      { weekStart: '2026-12-28', level: loadOf(2).level },
    ];
    expect(findRedChainAlerts(weeks)).toEqual([
      { weekStart: '2026-12-21', previousWeekStart: '2026-12-14' },
    ]);
  });

  it('une semaine intermédiaire absente casse l’enchaînement', () => {
    expect(
      findRedChainAlerts([
        { weekStart: '2026-12-14', level: 'red' },
        { weekStart: '2026-12-28', level: 'red' },
      ]),
    ).toEqual([]);
  });
});

describe('CA8 : proposition de déplacement', () => {
  const full = loadOf(0).capacity;
  const month: MonthWeek[] = [
    { weekStart: '2026-12-07', points: 8, capacity: full },
    { weekStart: '2026-12-14', points: 14, capacity: full },
    { weekStart: '2026-12-21', points: 14, capacity: full },
    { weekStart: '2026-12-28', points: 4, capacity: full },
  ];

  it('propose la plus légère, jamais la semaine en alerte', () => {
    expect(proposeMove('2026-12-21', month)?.toWeekStart).toBe('2026-12-28');
  });

  it('toutes rouges : la plus légère est proposée ; aucune autre : null', () => {
    const reds = month.map((w) => ({ ...w, points: 13 + (w.weekStart === '2026-12-07' ? 5 : 0) }));
    expect(proposeMove('2026-12-21', reds)?.toWeekStart).toBe('2026-12-14');
    expect(proposeMove('2026-12-21', [month[2] as MonthWeek])).toBeNull();
  });
});
