import { MESSAGES } from '../messages.js';

/** Erreur métier typée d'un repository ; `code` est stable (traduit en HTTP par les routes). */
export class RepositoryError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

/** Suppression d'un domaine refusée : il contient encore des objectifs (actifs ou archivés). */
export class LifeDomainInUseError extends RepositoryError {
  readonly domainId: string;
  readonly goalCount: number;
  constructor(domainId: string, goalCount: number) {
    super('life_domain_in_use', MESSAGES.lifeDomainInUse);
    this.domainId = domainId;
    this.goalCount = goalCount;
  }
}

/** Suppression refusée : dernier domaine, il contient encore des objectifs. */
export class LastDomainWithGoalsError extends RepositoryError {
  readonly domainId: string;
  constructor(domainId: string) {
    super('life_domain_last_with_goals', MESSAGES.lastDomainWithGoals);
    this.domainId = domainId;
  }
}

/** Destination de déplacement identique au domaine supprimé. */
export class InvalidMoveTargetError extends RepositoryError {
  readonly domainId: string;
  constructor(domainId: string) {
    super('invalid_move_target', MESSAGES.invalidMoveTarget);
    this.domainId = domainId;
  }
}

export type InvalidReorderReason = 'duplicate' | 'missing' | 'unknown';

export class InvalidReorderError extends RepositoryError {
  readonly reason: InvalidReorderReason;
  constructor(reason: InvalidReorderReason) {
    super('invalid_reorder', MESSAGES.invalidReorder);
    this.reason = reason;
  }
}

/** Domaine inexistant ou appartenant à une autre utilisatrice. */
export class GoalDomainNotFoundError extends RepositoryError {
  readonly domainId: string;
  constructor(domainId: string) {
    super('goal_domain_not_found', MESSAGES.domainNotFound);
    this.domainId = domainId;
  }
}

export class InvalidImagePathError extends RepositoryError {
  constructor() {
    super('invalid_image_path', MESSAGES.invalidImagePath);
  }
}

/**
 * Vrai si l'erreur (ou l'une de ses causes) porte ce code SQLSTATE Postgres ; avec `constraint`,
 * le nom de la contrainte violée doit aussi correspondre (le code seul est trop large : plusieurs
 * clés étrangères partagent la 23503).
 */
export function hasPgCode(error: unknown, code: string, constraint?: string): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (typeof current === 'object' && current !== null && !seen.has(current)) {
    seen.add(current);
    const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (
      candidate.code === code &&
      (constraint === undefined || candidate.constraint === constraint)
    ) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}
