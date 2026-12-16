import type { FastifyInstance } from 'fastify';
import { healthResponseSchema, type HealthResponse } from '@numee/shared';
import { MESSAGES } from '../messages.js';

export const HEALTH_TIMEOUT_MS = 2000;

function timeout(ms: number): { promise: Promise<never>; cancel: () => void } {
  let timer: NodeJS.Timeout | undefined;
  const promise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`Délai de ${ms} ms dépassé`)), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/** `GET /health` : public ; 200 si la base répond, 503 sinon (sans détail technique). */
export function registerHealthRoute(
  app: FastifyInstance,
  checkDatabase: () => Promise<unknown>,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): void {
  app.get(
    '/health',
    { schema: { response: { 200: healthResponseSchema, 503: healthResponseSchema } } },
    async (request, reply): Promise<HealthResponse> => {
      const limit = timeout(timeoutMs);
      try {
        await Promise.race([checkDatabase(), limit.promise]);
        return { status: 'ok', database: 'up' };
      } catch (error) {
        request.log.error({ err: error }, MESSAGES.databaseUnavailable);
        return reply.code(503).send({ status: 'error', database: 'down' });
      } finally {
        limit.cancel();
      }
    },
  );
}
