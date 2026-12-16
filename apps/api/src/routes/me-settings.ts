import type { FastifyInstance, preValidationAsyncHookHandler } from 'fastify';
import {
  updateUserSettingsSchema,
  userSettingsSchema,
  type UpdateUserSettingsInput,
} from '@numee/shared';
import { NotFoundError } from '../errors.js';
import { reposOf } from '../session.js';
import { toUserSettingsOutput } from '../serializers.js';

/** Réglages de l'utilisateur courant (identité lue dans la session uniquement). */
export function registerMeSettingsRoutes(
  app: FastifyInstance,
  requireUser: preValidationAsyncHookHandler,
): void {
  app.get(
    '/me/settings',
    { preValidation: requireUser, schema: { response: { 200: userSettingsSchema } } },
    async (request) => {
      const row = await reposOf(request).userSettings.get();
      if (!row) throw new NotFoundError();
      return toUserSettingsOutput(row);
    },
  );

  app.patch<{ Body: UpdateUserSettingsInput }>(
    '/me/settings',
    {
      preValidation: requireUser,
      schema: { body: updateUserSettingsSchema, response: { 200: userSettingsSchema } },
    },
    async (request) => {
      const row = await reposOf(request).userSettings.update(request.body);
      if (!row) throw new NotFoundError();
      return toUserSettingsOutput(row);
    },
  );

  // La ligne user_settings est créée à l'inscription (rgv.6) : GET/PATCH répondent 404 sans ligne.
  // DELETE reste exposée (CA6 : 404 après suppression) ; voir ADR 0005 §11.
  app.delete('/me/settings', { preValidation: requireUser }, async (request, reply) => {
    const deleted = await reposOf(request).userSettings.delete();
    if (!deleted) throw new NotFoundError();
    return reply.code(204).send();
  });
}
