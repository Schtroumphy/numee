import {
  DEFAULT_LIFE_DOMAINS,
  GOAL_STATUSES,
  PROGRESS_MAX,
  PROGRESS_MIN,
  YEAR_MAX,
  YEAR_MIN,
} from '@numee/domain';
import { describe, expect, it } from 'vitest';
import {
  GOAL_PROGRESS_MAX,
  GOAL_PROGRESS_MIN,
  GOAL_STATUS_VALUES,
  GOAL_YEAR_MAX,
  GOAL_YEAR_MIN,
  LIFE_DOMAIN_EMOJI_MAX,
  LIFE_DOMAIN_NAME_MAX,
  createLifeDomainSchema,
  createAnnualGoalSchema,
} from './year.js';

describe('parité des constantes domaine / shared (ADR 0011)', () => {
  it('CA5 · statuts identiques', () => {
    expect([...GOAL_STATUS_VALUES]).toEqual([...GOAL_STATUSES]);
  });

  it('CA4 · bornes de progression identiques', () => {
    expect(GOAL_PROGRESS_MIN).toBe(PROGRESS_MIN);
    expect(GOAL_PROGRESS_MAX).toBe(PROGRESS_MAX);
  });

  it('CA3 · bornes d’année identiques', () => {
    expect(GOAL_YEAR_MIN).toBe(YEAR_MIN);
    expect(GOAL_YEAR_MAX).toBe(YEAR_MAX);
  });

  it('CA1 · chaque domaine par défaut passe le schéma de création', () => {
    for (const d of DEFAULT_LIFE_DOMAINS) {
      expect(createLifeDomainSchema.safeParse({ name: d.name, emoji: d.emoji }).success).toBe(true);
      expect(d.name.length).toBeLessThanOrEqual(LIFE_DOMAIN_NAME_MAX);
      expect(d.emoji.length).toBeLessThanOrEqual(LIFE_DOMAIN_EMOJI_MAX);
    }
  });

  it('CA3 · les bornes d’année du schéma de création sont celles du domaine', () => {
    const domainId = '01900000-0000-7000-8000-000000000001';
    const base = { domainId, title: 'T' };
    expect(createAnnualGoalSchema.safeParse({ ...base, year: YEAR_MIN }).success).toBe(true);
    expect(createAnnualGoalSchema.safeParse({ ...base, year: YEAR_MAX }).success).toBe(true);
    expect(createAnnualGoalSchema.safeParse({ ...base, year: YEAR_MIN - 1 }).success).toBe(false);
    expect(createAnnualGoalSchema.safeParse({ ...base, year: YEAR_MAX + 1 }).success).toBe(false);
  });
});
