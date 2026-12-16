import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_SETTINGS, LOAD_ITEM_TYPES } from './settings.js';

describe('DEFAULT_USER_SETTINGS', () => {
  it('reprend les valeurs du PRD', () => {
    expect(DEFAULT_USER_SETTINGS.timezone).toBe('Europe/Paris');
    expect(DEFAULT_USER_SETTINGS.weekStart).toBe(1);
    expect(DEFAULT_USER_SETTINGS.reviewDay).toBe(7);
    expect(DEFAULT_USER_SETTINGS.loadThreshold).toBe(12);
  });

  it('définit un point entier (0 à 5) pour chaque type', () => {
    for (const type of LOAD_ITEM_TYPES) {
      const points = DEFAULT_USER_SETTINGS.loadPoints[type];
      expect(Number.isInteger(points)).toBe(true);
      expect(points).toBeGreaterThanOrEqual(0);
      expect(points).toBeLessThanOrEqual(5);
    }
    expect(Object.keys(DEFAULT_USER_SETTINGS.loadPoints).sort()).toEqual(
      [...LOAD_ITEM_TYPES].sort(),
    );
  });
});
