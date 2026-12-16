import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_SETTINGS, LOAD_ITEM_TYPES } from '../settings.js';
import { LoadInputError } from './errors.js';
import { defaultPointsFor, externalEventPoints, itemPoints } from './points.js';
import type { ExternalLoadItem, PersonalLoadItem } from './types.js';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof LoadInputError ? error.code : `autre:${String(error)}`;
  }
  return undefined;
}

const START = '2026-12-16T10:00:00Z';

describe('externalEventPoints (CA1)', () => {
  it.each([
    ['0 min', '2026-12-16T10:00:00Z', 0],
    ['1 min', '2026-12-16T10:01:00Z', 1],
    ['1 h', '2026-12-16T11:00:00Z', 1],
    ['2 h', '2026-12-16T12:00:00Z', 1],
    ['2 h 00 min 01 s', '2026-12-16T12:00:01Z', 2],
    ['2 h 00 min 00,001 s', '2026-12-16T12:00:00.001Z', 2],
    ['2 h 01', '2026-12-16T12:01:00Z', 2],
    ['3 h', '2026-12-16T13:00:00Z', 2],
    ['4 h', '2026-12-16T14:00:00Z', 2],
    ['4 h 01', '2026-12-16T14:01:00Z', 3],
    ['6 h', '2026-12-16T16:00:00Z', 3],
    ['6 h 01', '2026-12-16T16:01:00Z', 4],
    ['24 h', '2026-12-17T10:00:00Z', 12],
    ['multi-jours 3 jours', '2026-12-19T10:00:00Z', 36],
  ])('durée %s', (_label, end, expected) => {
    expect(externalEventPoints(START, end)).toBe(expected);
  });

  it('dépend de la durée réelle, pas des fuseaux d’écriture', () => {
    expect(externalEventPoints('2026-12-16T11:00:00+01:00', '2026-12-16T12:00:00Z')).toBe(1);
    expect(externalEventPoints('2026-12-16T10:00:00+01:00', '2026-12-16T12:30:00Z')).toBe(2);
    expect(externalEventPoints('2026-12-16T05:00:00-05:00', '2026-12-16T14:01:00+02:00')).toBe(2);
    expect(externalEventPoints('2026-12-16T05:00:00-05:00', '2026-12-16T14:00:00+02:00')).toBe(1);
  });

  it('compte la durée réelle la nuit du passage à l’heure d’été (Paris, 2026-03-29)', () => {
    // 00:00 +01:00 -> 03:00 +02:00 : 2 h réelles (et non 3 h d’horloge murale).
    expect(externalEventPoints('2026-03-29T00:00:00+01:00', '2026-03-29T03:00:00+02:00')).toBe(1);
    expect(externalEventPoints('2026-03-29T00:00:00+01:00', '2026-03-29T03:01:00+02:00')).toBe(2);
  });

  it('rejette une fin avant le début (invalid-duration)', () => {
    expect(codeOf(() => externalEventPoints('2026-12-16T12:00:00Z', '2026-12-16T11:59:59Z'))).toBe(
      'invalid-duration',
    );
  });

  it('rejette un instant mal formé ou sans décalage (invalid-instant)', () => {
    expect(codeOf(() => externalEventPoints('2026-12-16T10:00', '2026-12-16T12:00:00Z'))).toBe(
      'invalid-instant',
    );
    expect(codeOf(() => externalEventPoints(START, 'bientôt'))).toBe('invalid-instant');
  });
});

describe('itemPoints (CA1)', () => {
  function personal(type: PersonalLoadItem['type'], points: number): PersonalLoadItem {
    return { kind: 'personal', id: `${type}-${points}`, type, points };
  }

  it.each(LOAD_ITEM_TYPES)('un élément perso de type %s rapporte ses points tels quels', (type) => {
    for (const points of [0, 1, 2, 3, 4, 5]) {
      expect(itemPoints(personal(type, points))).toBe(points);
    }
  });

  it('un sport à 0 reste à 0 et un rendez-vous réglé à 3 rapporte 3', () => {
    expect(itemPoints(personal('sport', 0))).toBe(0);
    expect(itemPoints(personal('appointment', 3))).toBe(3);
  });

  it('n’interprète pas les bornes de saisie : seul un entier >= 0 est exigé', () => {
    expect(itemPoints(personal('todo', 9))).toBe(9);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejette des points perso invalides (%s) avec invalid-points',
    (points) => {
      expect(codeOf(() => itemPoints(personal('todo', points)))).toBe('invalid-points');
    },
  );

  it('calcule un événement externe selon sa durée', () => {
    const external: ExternalLoadItem = {
      kind: 'external',
      id: 'e1',
      startsAt: '2026-12-16T09:00:00+01:00',
      endsAt: '2026-12-16T11:00:00+01:00',
    };
    expect(itemPoints(external)).toBe(1);
    expect(itemPoints({ ...external, endsAt: '2026-12-16T12:00:00+01:00' })).toBe(2);
  });

  it('propage les erreurs de durée et d’instant des événements externes', () => {
    const base: ExternalLoadItem = { kind: 'external', id: 'e', startsAt: START, endsAt: START };
    expect(codeOf(() => itemPoints({ ...base, endsAt: '2026-12-16T09:00:00Z' }))).toBe(
      'invalid-duration',
    );
    expect(codeOf(() => itemPoints({ ...base, startsAt: 'nope' }))).toBe('invalid-instant');
  });
});

describe('defaultPointsFor', () => {
  it('rend les points par défaut du type, sans jamais servir au calcul', () => {
    const custom = { appointment: 3, outing: 2, todo: 0, sport: 5 };
    expect(defaultPointsFor('appointment', custom)).toBe(3);
    expect(defaultPointsFor('outing', custom)).toBe(2);
    expect(defaultPointsFor('todo', custom)).toBe(0);
    expect(defaultPointsFor('sport', custom)).toBe(5);
    for (const type of LOAD_ITEM_TYPES) {
      expect(defaultPointsFor(type, DEFAULT_USER_SETTINGS.loadPoints)).toBe(1);
    }
  });
});
