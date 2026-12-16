import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.mjs';

describe('parseEnv', () => {
  it('lit KEY=valeur et ignore les commentaires', () => {
    expect(parseEnv('# c\nA=1\n\nB=deux')).toEqual({ A: '1', B: 'deux' });
  });
  it('retire les commentaires inline des valeurs non quotées', () => {
    expect(parseEnv('A=3000 # port api')).toEqual({ A: '3000' });
  });
  it('conserve # dans une valeur quotée', () => {
    expect(parseEnv('A="x # y"')).toEqual({ A: 'x # y' });
  });
});
