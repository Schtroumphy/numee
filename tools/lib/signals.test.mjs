import { describe, expect, it } from 'vitest';
import { TERMINATION_SIGNALS, decideSignal, exitCodeForSignal } from './signals.mjs';

describe('codes de sortie des signaux d’arrêt', () => {
  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ])('%s → %i', (signal, code) => {
    expect(exitCodeForSignal(signal)).toBe(code);
  });
  it('un signal non géré n’a pas de code', () => {
    expect(exitCodeForSignal('SIGUSR1')).toBeNull();
  });
  it('la table couvre exactement INT, TERM et HUP', () => {
    expect(TERMINATION_SIGNALS.map(([name]) => name).sort()).toEqual([
      'SIGHUP',
      'SIGINT',
      'SIGTERM',
    ]);
  });
});

describe('decideSignal (un seul relais)', () => {
  it('le premier signal est relayé avec son code', () => {
    expect(decideSignal(null, 'SIGHUP')).toEqual({ relay: true, code: 129 });
  });
  it('un second signal est ignoré et ne change pas le code', () => {
    expect(decideSignal(130, 'SIGTERM')).toEqual({ relay: false, code: 130 });
  });
  it('un signal non géré n’est pas relayé', () => {
    expect(decideSignal(null, 'SIGUSR1')).toEqual({ relay: false, code: null });
  });
});
