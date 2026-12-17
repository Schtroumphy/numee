import type { FastifyInstance, preValidationAsyncHookHandler } from 'fastify';
import {
  createLifeDomainSchema,
  deleteLifeDomainQuerySchema,
  lifeDomainListSchema,
  lifeDomainParamsSchema,
  lifeDomainSchema,
  reorderLifeDomainsSchema,
  updateLifeDomainSchema,
  type CreateLifeDomainInput,
  type DeleteLifeDomainQuery,
  type LifeDomainParams,
  type ReorderLifeDomainsInput,
  type UpdateLifeDomainInput,
} from '@numee/shared';
import { HttpError, NotFoundError } from '../errors.js';
import { ERROR_CODES, MESSAGES } from '../messages.js';
import {
  GoalDomainNotFoundError,
  InvalidMoveTargetError,
  InvalidReorderError,
  LastDomainWithGoalsError,
  LifeDomainInUseError,
} from '../repositories/errors.js';
import { reposOf } from '../session.js';
import { toLifeDomainOutput } from '../serializers.js';

/** Traduit une erreur typée de repository en erreur HTTP ; les autres sont relancées telles quelles. */
function toHttpError(error: unknown): unknown {
  if (error instanceof LifeDomainInUseError) {
    return new HttpError(409, ERROR_CODES.lifeDomainInUse, MESSAGES.lifeDomainInUse);
  }
  if (error instanceof LastDomainWithGoalsError) {
    return new HttpError(409, ERROR_CODES.lastDomainWithGoals, MESSAGES.lastDomainWithGoals);
  }
  if (error instanceof InvalidMoveTargetError) {
    return new HttpError(400, ERROR_CODES.invalidMoveTarget, MESSAGES.invalidMoveTarget);
  }
  if (error instanceof InvalidReorderError) {
    return new HttpError(400, ERROR_CODES.invalidReorder, MESSAGES.invalidReorder);
  }
  if (error instanceof GoalDomainNotFoundError) return new NotFoundError();
  return error;
}

/** Domaines de vie de l'utilisatrice courante (identité lue dans la session uniquement). */
export function registerLifeDomainsRoutes(
  app: FastifyInstance,
  requireUser: preValidationAsyncHookHandler,
): void {
  app.get(
    '/life-domains',
    { preValidation: requireUser, schema: { response: { 200: lifeDomainListSchema } } },
    async (request) => (await reposOf(request).lifeDomains.list()).map(toLifeDomainOutput),
  );

  app.post<{ Body: CreateLifeDomainInput }>(
    '/life-domains',
    {
      preValidation: requireUser,
      schema: { body: createLifeDomainSchema, response: { 201: lifeDomainSchema } },
    },
    async (request, reply) => {
      const row = await reposOf(request).lifeDomains.create(request.body);
      return reply.code(201).send(toLifeDomainOutput(row));
    },
  );

  app.put<{ Body: ReorderLifeDomainsInput }>(
    '/life-domains/order',
    {
      preValidation: requireUser,
      schema: { body: reorderLifeDomainsSchema, response: { 200: lifeDomainListSchema } },
    },
    async (request) => {
      try {
        return (await reposOf(request).lifeDomains.reorder(request.body.ids)).map(
          toLifeDomainOutput,
        );
      } catch (error) {
        throw toHttpError(error);
      }
    },
  );

  app.patch<{ Params: LifeDomainParams; Body: UpdateLifeDomainInput }>(
    '/life-domains/:id',
    {
      preValidation: requireUser,
      schema: {
        params: lifeDomainParamsSchema,
        body: updateLifeDomainSchema,
        response: { 200: lifeDomainSchema },
      },
    },
    async (request) => {
      const row = await reposOf(request).lifeDomains.update(request.params.id, request.body);
      if (!row) throw new NotFoundError();
      return toLifeDomainOutput(row);
    },
  );

  app.delete<{ Params: LifeDomainParams; Querystring: DeleteLifeDomainQuery }>(
    '/life-domains/:id',
    {
      preValidation: requireUser,
      schema: { params: lifeDomainParamsSchema, querystring: deleteLifeDomainQuerySchema },
    },
    async (request, reply) => {
      let deleted: boolean;
      try {
        deleted = await reposOf(request).lifeDomains.delete(request.params.id, {
          moveGoalsTo: request.query.moveGoalsTo,
        });
      } catch (error) {
        throw toHttpError(error);
      }
      if (!deleted) throw new NotFoundError();
      return reply.code(204).send();
    },
  );
}
