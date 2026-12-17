import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readGoalsView, writeGoalsView } from './view-preference';

/* CA4 (ADR 0013) : préférence de vue des objectifs, par utilisatrice, sur l'appareil. */

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('CA4 · view-preference', () => {
  it('CA4 : vision board par défaut, sans rien de stocké', () => {
    expect(readGoalsView('user-a')).toBe('board');
  });

  it('CA4 : écrit puis relit « list » et « board »', () => {
    writeGoalsView('user-a', 'list');
    expect(readGoalsView('user-a')).toBe('list');
    writeGoalsView('user-a', 'board');
    expect(readGoalsView('user-a')).toBe('board');
  });

  it('CA4 : le choix est propre à chaque utilisatrice (clé par userId)', () => {
    writeGoalsView('user-a', 'list');
    expect(readGoalsView('user-b')).toBe('board');
    writeGoalsView('user-b', 'board');
    expect(readGoalsView('user-a')).toBe('list');
    const keys = Object.keys(localStorage);
    expect(keys.some((key) => key.includes('user-a'))).toBe(true);
  });

  it('CA4 : une valeur invalide stockée retombe sur le vision board', () => {
    writeGoalsView('user-a', 'list');
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, 'n-importe-quoi');
    expect(readGoalsView('user-a')).toBe('board');
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, '');
    expect(readGoalsView('user-a')).toBe('board');
  });

  it('CA4 : stockage indisponible en lecture : vision board, sans exception', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError');
    });
    expect(readGoalsView('user-a')).toBe('board');
  });

  it('CA4 : stockage indisponible en écriture : aucune exception', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('plein', 'QuotaExceededError');
    });
    expect(() => writeGoalsView('user-a', 'list')).not.toThrow();
  });
});
