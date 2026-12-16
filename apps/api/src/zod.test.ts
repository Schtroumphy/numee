import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { validatorCompiler } from './zod';

const compile = (schema: z.ZodType) =>
  (
    validatorCompiler as (o: {
      schema: unknown;
    }) => (d: unknown) => { value?: unknown; error?: unknown }
  )({
    schema,
  });

describe('validatorCompiler Zod', () => {
  const schema = z.object({ timezone: z.string() }).strict();

  it('CA3 · entrée valide : valeur renvoyée', () => {
    expect(compile(schema)({ timezone: 'Europe/Paris' })).toEqual({
      value: { timezone: 'Europe/Paris' },
    });
  });

  it('CA3 · entrée invalide : erreur, pas de valeur', () => {
    const r = compile(schema)({ timezone: 1 });
    expect(r.error).toBeDefined();
    expect(r.value).toBeUndefined();
  });

  it('CA5 · champ inconnu (user_id) rejeté par .strict()', () => {
    expect(compile(schema)({ timezone: 'x', user_id: 'autre' }).error).toBeDefined();
  });
});
