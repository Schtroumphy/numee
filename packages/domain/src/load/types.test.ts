import { describe, expect, it } from 'vitest';
import {
  AMBER_FROM_PERCENT,
  DEFAULT_WORKING_WEEKDAYS,
  EXTERNAL_EVENT_SLOT_MINUTES,
  LOAD_LEVELS,
  RED_ABOVE_PERCENT,
} from './types.js';

describe('constantes de charge', () => {
  it('fixe les niveaux dans l’ordre de gravité', () => {
    expect(LOAD_LEVELS).toEqual(['green', 'amber', 'red']);
  });

  it('fixe les seuils du PRD et la tranche des événements externes', () => {
    expect(AMBER_FROM_PERCENT).toBe(70);
    expect(RED_ABOVE_PERCENT).toBe(100);
    expect(EXTERNAL_EVENT_SLOT_MINUTES).toBe(120);
  });

  it('définit les jours ouvrés par défaut du lundi au vendredi, gelés', () => {
    expect(DEFAULT_WORKING_WEEKDAYS).toEqual([1, 2, 3, 4, 5]);
    expect(Object.isFrozen(DEFAULT_WORKING_WEEKDAYS)).toBe(true);
  });
});
