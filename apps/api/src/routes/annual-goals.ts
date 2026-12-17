import type { FastifyInstance, FastifyReply, preValidationAsyncHookHandler } from 'fastify';
import {
  GOAL_IMAGE_MAX_BYTES,
  GOAL_IMAGE_META,
  GOAL_IMAGE_FORMATS,
  canModifyGoal,
  checkGoalImage,
} from '@numee/domain';
import {
  annualGoalListSchema,
  annualGoalSchema,
  createAnnualGoalSchema,
  goalParamsSchema,
  listGoalsQuerySchema,
  updateGoalBodySchema,
  type CreateAnnualGoalInput,
  type GoalParams,
  type ListGoalsQuery,
  type UpdateGoalBody,
} from '@numee/shared';
import type { AnnualGoalsRepository } from '../repositories/annual-goals.js';
import { HttpError, NotFoundError } from '../errors.js';
import { ERROR_CODES, MESSAGES } from '../messages.js';
import { GoalDomainNotFoundError } from '../repositories/errors.js';
import { reposOf } from '../session.js';
import { goalStatusOf, toAnnualGoalOutput } from '../serializers.js';
import type { GoalImageStore } from '../uploads/goal-images.js';

const imageRejected = () => new HttpError(415, ERROR_CODES.imageRejected, MESSAGES.imageRejected);
const archived = () => new HttpError(409, ERROR_CODES.goalArchived, MESSAGES.goalArchived);

function translate(error: unknown): unknown {
  return error instanceof GoalDomainNotFoundError ? new NotFoundError() : error;
}

const CONTENT_TYPES = GOAL_IMAGE_FORMATS.map((f) => GOAL_IMAGE_META[f].mime);

/** Objectifs annuels de l'utilisatrice courante (identité lue dans la session uniquement). */
export function registerAnnualGoalsRoutes(
  app: FastifyInstance,
  requireUser: preValidationAsyncHookHandler,
  store: GoalImageStore,
): void {
  type Goal = NonNullable<Awaited<ReturnType<AnnualGoalsRepository['get']>>>;
  const auth = { preValidation: requireUser };

  /** Objectif de la session ou 404 ; 409 si archivé et `forWrite`. */
  async function loadGoal(
    request: Parameters<typeof reposOf>[0],
    id: string,
    forWrite: boolean,
  ): Promise<Goal> {
    const goal = await reposOf(request).annualGoals.get(id);
    if (!goal) throw new NotFoundError();
    if (forWrite && !canModifyGoal(goalStatusOf(goal.status))) throw archived();
    return goal;
  }

  app.get<{ Querystring: ListGoalsQuery }>(
    '/annual-goals',
    {
      ...auth,
      schema: { querystring: listGoalsQuerySchema, response: { 200: annualGoalListSchema } },
    },
    async (request) =>
      (
        await reposOf(request).annualGoals.listByYear(request.query.year, {
          includeArchived: request.query.includeArchived,
        })
      ).map(toAnnualGoalOutput),
  );

  app.post<{ Body: CreateAnnualGoalInput }>(
    '/annual-goals',
    { ...auth, schema: { body: createAnnualGoalSchema, response: { 201: annualGoalSchema } } },
    async (request, reply) => {
      try {
        const row = await reposOf(request).annualGoals.create(request.body);
        return reply.code(201).send(toAnnualGoalOutput(row));
      } catch (error) {
        throw translate(error);
      }
    },
  );

  app.get<{ Params: GoalParams }>(
    '/annual-goals/:id',
    { ...auth, schema: { params: goalParamsSchema, response: { 200: annualGoalSchema } } },
    async (request) => toAnnualGoalOutput(await loadGoal(request, request.params.id, false)),
  );

  app.patch<{ Params: GoalParams; Body: UpdateGoalBody }>(
    '/annual-goals/:id',
    {
      ...auth,
      schema: {
        params: goalParamsSchema,
        body: updateGoalBodySchema,
        response: { 200: annualGoalSchema },
      },
    },
    async (request) => {
      await loadGoal(request, request.params.id, true);
      try {
        const row = await reposOf(request).annualGoals.update(request.params.id, request.body);
        if (!row) throw new NotFoundError();
        return toAnnualGoalOutput(row);
      } catch (error) {
        throw translate(error);
      }
    },
  );

  for (const action of ['archive', 'unarchive'] as const) {
    app.post<{ Params: GoalParams }>(
      `/annual-goals/:id/${action}`,
      { ...auth, schema: { params: goalParamsSchema, response: { 200: annualGoalSchema } } },
      async (request) => {
        const row = await reposOf(request).annualGoals[action](request.params.id);
        if (!row) throw new NotFoundError();
        return toAnnualGoalOutput(row);
      },
    );
  }

  app.delete<{ Params: GoalParams }>(
    '/annual-goals/:id/image',
    { ...auth, schema: { params: goalParamsSchema, response: { 200: annualGoalSchema } } },
    async (request) => {
      await loadGoal(request, request.params.id, true);
      const change = await reposOf(request).annualGoals.clearImage(request.params.id);
      if (!change) throw new NotFoundError();
      if (change.previousPath) void store.remove(change.previousPath);
      return toAnnualGoalOutput(change.goal);
    },
  );

  app.get<{ Params: GoalParams }>(
    '/annual-goals/:id/image',
    { ...auth, schema: { params: goalParamsSchema } },
    async (request, reply: FastifyReply) => {
      const goal = await loadGoal(request, request.params.id, false);
      const stored = goal.imagePath;
      if (!stored || !stored.startsWith(`${request.user?.id ?? ''}/`)) throw new NotFoundError();
      const meta = Object.values(GOAL_IMAGE_META).find((m) => stored.endsWith(`.${m.ext}`));
      if (!meta) throw new NotFoundError();
      let opened: Awaited<ReturnType<GoalImageStore['open']>>;
      try {
        opened = await store.open(stored);
      } catch {
        throw new NotFoundError();
      }
      if (!opened) throw new NotFoundError();
      return reply
        .header('content-type', meta.mime)
        .header('content-length', opened.size)
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .header('cache-control', 'private, max-age=31536000, immutable')
        .header('content-disposition', 'inline')
        .send(opened.stream);
    },
  );

  // Scope encapsulé : le parser binaire et le gestionnaire d'erreurs ne touchent que le dépôt d'image.
  void app.register((scope, _options, done) => {
    scope.addContentTypeParser(
      CONTENT_TYPES,
      { parseAs: 'buffer', bodyLimit: GOAL_IMAGE_MAX_BYTES },
      (_request, body, next) => next(null, body),
    );
    const central = app.errorHandler;
    scope.setErrorHandler((error, request, reply) => {
      const code = (error as { code?: string }).code;
      if (code === 'FST_ERR_CTP_BODY_TOO_LARGE' || code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') {
        const status = code === 'FST_ERR_CTP_BODY_TOO_LARGE' ? 413 : 415;
        return reply
          .code(status)
          .send({ error: ERROR_CODES.imageRejected, message: MESSAGES.imageRejected });
      }
      return central(error, request, reply);
    });

    scope.put<{ Params: GoalParams; Body: Buffer }>(
      '/annual-goals/:id/image',
      { ...auth, schema: { params: goalParamsSchema, response: { 200: annualGoalSchema } } },
      async (request) => {
        const repo = reposOf(request).annualGoals;
        await loadGoal(request, request.params.id, true);
        const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
        const check = checkGoalImage(body);
        if (!check.ok) {
          throw check.reason === 'too_large'
            ? new HttpError(413, ERROR_CODES.imageRejected, MESSAGES.imageRejected)
            : imageRejected();
        }
        const userId = request.user?.id ?? '';
        const path = await store.save(userId, body, check.format);
        let change;
        try {
          change = await repo.setImage(request.params.id, path);
        } catch (error) {
          await store.remove(path);
          throw error;
        }
        if (!change) {
          await store.remove(path);
          throw new NotFoundError();
        }
        if (change.previousPath) void store.remove(change.previousPath);
        return toAnnualGoalOutput(change.goal);
      },
    );
    done();
  });
}
