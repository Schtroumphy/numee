import { describe, expect, it } from 'vitest';
import {
  deleteLifeDomainQuerySchema,
  lifeDomainListSchema,
  lifeDomainParamsSchema,
} from './year.js';

const ID = '3f2b8c1e-5a4d-4e7b-9c2a-1d6e8f0a4b3c';

describe('lifeDomainParamsSchema', () => {
  it('accepte un uuid', () => {
    expect(lifeDomainParamsSchema.safeParse({ id: ID }).success).toBe(true);
  });

  it.each(['abc', '1', ' ', ''])("refuse l'identifiant %j", (id) => {
    const result = lifeDomainParamsSchema.safeParse({ id });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Identifiant de domaine invalide.');
  });

  it('refuse un champ inconnu', () => {
    expect(lifeDomainParamsSchema.safeParse({ id: ID, userId: ID }).success).toBe(false);
  });
});

describe('deleteLifeDomainQuerySchema', () => {
  it('accepte une requête vide ou avec destination', () => {
    expect(deleteLifeDomainQuerySchema.safeParse({}).success).toBe(true);
    expect(deleteLifeDomainQuerySchema.safeParse({ moveGoalsTo: ID }).success).toBe(true);
  });

  it('refuse une destination mal formée ou un champ inconnu', () => {
    expect(deleteLifeDomainQuerySchema.safeParse({ moveGoalsTo: 'x' }).success).toBe(false);
    expect(deleteLifeDomainQuerySchema.safeParse({ foo: 'x' }).success).toBe(false);
  });
});

describe('lifeDomainListSchema', () => {
  it('accepte une liste vide', () => {
    expect(lifeDomainListSchema.safeParse([]).success).toBe(true);
  });
});
