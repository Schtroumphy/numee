import type { FastifySchemaCompiler } from 'fastify';
import { z } from 'zod';

// Messages de validation Zod en français.
z.config(z.locales.fr());

/** Erreur de validation d'une entrée (corps, paramètres, requête) ; traduite en 400 par le gestionnaire d'erreurs. */
export class RequestValidationError extends Error {
  readonly statusCode = 400;
  constructor(readonly issues: z.core.$ZodIssue[]) {
    super('Données invalides.');
    this.name = 'RequestValidationError';
  }
}

/** Branche les schémas Zod sur `schema: { body, params, querystring }` de Fastify. */
export const validatorCompiler: FastifySchemaCompiler<z.ZodType> =
  ({ schema }) =>
  (data) => {
    const result = schema.safeParse(data);
    return result.success
      ? { value: result.data }
      : { error: new RequestValidationError(result.error.issues) };
  };

/** Sérialise les réponses via Zod : retire les champs non déclarés (ex. `userId`). */
export const serializerCompiler =
  ({ schema }: { schema: z.ZodType }) =>
  (data: unknown): string =>
    JSON.stringify(schema.parse(data));
