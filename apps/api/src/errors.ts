import type { FastifyError, FastifyInstance } from 'fastify';
import type { ApiError, FieldError } from '@numee/shared';
import { ERROR_CODES, MESSAGES } from './messages.js';
import { RequestValidationError } from './zod.js';

/** Erreur métier traduite telle quelle en réponse HTTP (message déjà français et sûr). */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export class UnauthorizedError extends HttpError {
  constructor() {
    super(401, ERROR_CODES.unauthenticated, MESSAGES.unauthenticated);
  }
}

export class NotFoundError extends HttpError {
  constructor() {
    super(404, ERROR_CODES.notFound, MESSAGES.notFound);
  }
}

function fieldErrors(error: RequestValidationError): FieldError[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || '(corps)',
    message: issue.message,
  }));
}

/** Installe le gestionnaire d'erreurs unique et le 404 par défaut (ADR 0005 §2). */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    const body: ApiError = { error: ERROR_CODES.notFound, message: MESSAGES.notFound };
    return reply.code(404).send(body);
  });

  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof RequestValidationError) {
      const body: ApiError = {
        error: ERROR_CODES.validation,
        message: MESSAGES.invalidData,
        details: fieldErrors(error),
      };
      return reply.code(400).send(body);
    }
    if (error instanceof HttpError) {
      const body: ApiError = { error: error.code, message: error.message };
      return reply.code(error.statusCode).send(body);
    }
    // Erreurs de protocole levées par Fastify (JSON mal formé, type de contenu, taille...).
    const status = (error as FastifyError).statusCode;
    if (status !== undefined && status >= 400 && status < 500) {
      const body: ApiError = {
        error: ERROR_CODES.validation,
        message: status === 400 ? MESSAGES.invalidData : MESSAGES.invalidRequest,
      };
      return reply.code(status).send(body);
    }
    // Erreur inattendue : détail journalisé côté serveur uniquement.
    request.log.error({ err: error }, 'Erreur interne non gérée');
    const body: ApiError = { error: ERROR_CODES.internal, message: MESSAGES.internal };
    return reply.code(500).send(body);
  });
}
