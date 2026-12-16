import { describe, expect, it } from 'vitest';
import { annualGoals, lifeDomains, users, userSettings } from './index';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function generateId(table: { id: { defaultFn?: (() => unknown) | undefined } }): string {
  const fn = table.id.defaultFn;
  if (!fn) throw new Error("La colonne id n'a pas de générateur applicatif");
  return String(fn());
}

describe('génération des id (CA3)', () => {
  it.each([
    ['users', users],
    ['user_settings', userSettings],
    ['life_domains', lifeDomains],
    ['annual_goals', annualGoals],
  ])('CA3 · %s : id v7 avec variant RFC 4122', (_nom, table) => {
    for (let i = 0; i < 50; i++) {
      expect(generateId(table)).toMatch(UUID_V7);
    }
  });

  it('CA3 · ids uniques', () => {
    const ids = new Set(Array.from({ length: 500 }, () => generateId(users)));
    expect(ids.size).toBe(500);
  });

  it('CA3 · ordre croissant dans le temps (tri lexicographique)', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push(generateId(users));
      await new Promise((resolve) => setTimeout(resolve, 3));
    }
    expect([...ids].sort()).toEqual(ids);
  });
});
