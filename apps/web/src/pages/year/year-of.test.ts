import { describe, expect, it } from 'vitest';
import { yearOf } from './progress';

describe('CA1 · yearOf (année affichée par défaut)', () => {
  it('année civile dans le fuseau demandé', () => {
    const instant = new Date('2026-12-31T23:30:00Z');
    expect(yearOf(instant, 'UTC')).toBe(2026);
    expect(yearOf(instant, 'Europe/Paris')).toBe(2027);
    expect(yearOf(instant, 'America/Montreal')).toBe(2026);
  });

  it('début d’année vu de l’Amérique : encore l’année précédente', () => {
    const instant = new Date('2027-01-01T03:00:00Z');
    expect(yearOf(instant, 'America/Montreal')).toBe(2026);
    expect(yearOf(instant, 'Europe/Paris')).toBe(2027);
  });
});
