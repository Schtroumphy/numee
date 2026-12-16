import { describe, expect, it } from 'vitest';
import { LoadInputError, type LoadInputErrorCode } from './errors.js';

describe('LoadInputError', () => {
  it('porte un code stable, le détail et un message préfixé par le code', () => {
    const error = new LoadInputError('invalid-date', '2026-02-30');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(LoadInputError);
    expect(error.name).toBe('LoadInputError');
    expect(error.code).toBe('invalid-date');
    expect(error.detail).toBe('2026-02-30');
    expect(error.message).toBe('invalid-date: 2026-02-30');
  });

  it('conserve chacun des codes publiés', () => {
    const codes: LoadInputErrorCode[] = [
      'invalid-date',
      'invalid-instant',
      'invalid-duration',
      'invalid-threshold',
      'invalid-points',
      'invalid-weekday',
      'unordered-weeks',
      'duplicate-week',
      'invalid-capacity',
      'invalid-item',
      'invalid-week-days',
      'unsafe-arithmetic',
    ];
    for (const code of codes) {
      const error = new LoadInputError(code, 'x');
      expect(error.code).toBe(code);
      expect(error.message).toBe(`${code}: x`);
    }
  });
});
