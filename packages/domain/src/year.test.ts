import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIFE_DOMAINS,
  GOAL_STATUSES,
  PROGRESS_MAX,
  PROGRESS_MIN,
  YEAR_MAX,
  YEAR_MIN,
  isGoalStatus,
  isValidGoalYear,
  isValidProgress,
} from './year.js';
import * as domain from './index.js';

describe('constantes de l’année', () => {
  it('CA5 · statuts : active et archived uniquement, dans cet ordre', () => {
    expect([...GOAL_STATUSES]).toEqual(['active', 'archived']);
  });

  it('CA4 · bornes de progression 0..100', () => {
    expect(PROGRESS_MIN).toBe(0);
    expect(PROGRESS_MAX).toBe(100);
  });

  it('CA3 · bornes d’année 2000..2100', () => {
    expect(YEAR_MIN).toBe(2000);
    expect(YEAR_MAX).toBe(2100);
  });

  it('les constantes et fonctions sont exportées depuis l’index du domaine', () => {
    expect(domain.DEFAULT_LIFE_DOMAINS).toBe(DEFAULT_LIFE_DOMAINS);
    expect(domain.isValidProgress).toBe(isValidProgress);
    expect(domain.isValidGoalYear).toBe(isValidGoalYear);
    expect(domain.isGoalStatus).toBe(isGoalStatus);
    expect(domain.GOAL_STATUSES).toBe(GOAL_STATUSES);
  });
});

describe('isValidProgress', () => {
  it.each([0, 1, 50, 99, 100])('CA4 · %s est accepté', (value) => {
    expect(isValidProgress(value)).toBe(true);
  });

  it.each([-1, 101, 12.5, 0.1, 99.999, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER])(
    'CA4 · %s est refusé',
    (value) => {
      expect(isValidProgress(value)).toBe(false);
    },
  );

  it('CA4 · une chaîne ou une valeur non numérique est refusée', () => {
    for (const value of ['5', '', null, undefined, {}, [], true]) {
      expect(isValidProgress(value as number)).toBe(false);
    }
  });
});

describe('isValidGoalYear', () => {
  it.each([2000, 2026, 2100])('CA3 · %s est accepté', (value) => {
    expect(isValidGoalYear(value)).toBe(true);
  });

  it.each([1999, 2101, 2026.5, 0, -2026, NaN, Infinity])('CA3 · %s est refusé', (value) => {
    expect(isValidGoalYear(value)).toBe(false);
  });

  it('CA3 · une chaîne est refusée', () => {
    expect(isValidGoalYear('2026' as unknown as number)).toBe(false);
  });
});

describe('isGoalStatus', () => {
  it.each(['active', 'archived'])('CA5 · %s est un statut', (value) => {
    expect(isGoalStatus(value)).toBe(true);
  });

  it.each(['done', 'Active', 'ARCHIVED', '', ' active', 'actif', null, undefined, 1, {}])(
    'CA5 · %j n’est pas un statut',
    (value) => {
      expect(isGoalStatus(value)).toBe(false);
    },
  );
});

describe('DEFAULT_LIFE_DOMAINS', () => {
  it('CA1 · les 6 domaines du PRD, dans l’ordre', () => {
    expect(DEFAULT_LIFE_DOMAINS.map((d) => [d.name, d.emoji])).toEqual([
      ['Santé', '🌿'],
      ['Voyages', '✈️'],
      ['Carrière', '🚀'],
      ['Finances', '💰'],
      ['Maison', '🏡'],
      ['Relations', '💛'],
    ]);
  });

  it('CA1 · noms uniques, non vides, ≤ 40 caractères ; emoji non vide ≤ 16', () => {
    expect(new Set(DEFAULT_LIFE_DOMAINS.map((d) => d.name)).size).toBe(DEFAULT_LIFE_DOMAINS.length);
    for (const d of DEFAULT_LIFE_DOMAINS) {
      expect(d.name.trim().length).toBeGreaterThan(0);
      expect(d.name.length).toBeLessThanOrEqual(40);
      expect(d.emoji.length).toBeGreaterThan(0);
      expect(d.emoji.length).toBeLessThanOrEqual(16);
    }
  });

  it('CA2 · la liste et chaque élément sont gelés (profondément)', () => {
    expect(Object.isFrozen(DEFAULT_LIFE_DOMAINS)).toBe(true);
    for (const d of DEFAULT_LIFE_DOMAINS) expect(Object.isFrozen(d)).toBe(true);
  });

  it('CA2 · toute tentative de modification échoue sans effet', () => {
    expect(() => {
      (DEFAULT_LIFE_DOMAINS as unknown as [{ name: string }])[0].name = 'Autre';
    }).toThrow();
    expect(() => {
      (DEFAULT_LIFE_DOMAINS as unknown as unknown[]).push({});
    }).toThrow();
    expect(DEFAULT_LIFE_DOMAINS[0]?.name).toBe('Santé');
    expect(DEFAULT_LIFE_DOMAINS).toHaveLength(6);
  });
});
