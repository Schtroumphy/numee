/** Décision de suppression d'un domaine de vie (spec xt2.2, CA6 et CA7). */
export type DomainDeletionPlan =
  | { action: 'delete' }
  | { action: 'move_then_delete'; targetId: string }
  | { action: 'refuse'; reason: 'needs_target' | 'last_domain' | 'invalid_target' };

export interface DomainDeletionInput {
  domainId: string;
  /** Tous les domaines de l'utilisatrice, y compris `domainId`. */
  domainIds: readonly string[];
  /** Objectifs du domaine, actifs et archivés. */
  goalCount: number;
  moveToId?: string | null;
}

/** Décide comment supprimer un domaine : directement, après déplacement des objectifs, ou pas du tout. */
export function planDomainDeletion(input: DomainDeletionInput): DomainDeletionPlan {
  const { domainId, domainIds, goalCount, moveToId } = input;
  if (goalCount <= 0) return { action: 'delete' };
  if (domainIds.every((id) => id === domainId)) return { action: 'refuse', reason: 'last_domain' };
  if (moveToId === undefined || moveToId === null) {
    return { action: 'refuse', reason: 'needs_target' };
  }
  if (moveToId === domainId || !domainIds.includes(moveToId)) {
    return { action: 'refuse', reason: 'invalid_target' };
  }
  return { action: 'move_then_delete', targetId: moveToId };
}

export type MoveDirection = 'up' | 'down';

/** Nouvel ordre après un déplacement d'un cran ; copie identique aux bornes ou si l'id est absent. */
export function moveId<T>(ids: readonly T[], id: T, direction: MoveDirection): T[] {
  const from = ids.indexOf(id);
  if (from === -1) return [...ids];
  return moveToIndex(ids, from, direction === 'up' ? from - 1 : from + 1);
}

/** Déplace l'élément `from` vers l'index `to` (bornes bridées) ; l'entrée n'est pas modifiée. */
export function moveToIndex<T>(ids: readonly T[], from: number, to: number): T[] {
  const result = [...ids];
  if (from < 0 || from >= result.length) return result;
  const target = Math.min(Math.max(to, 0), result.length - 1);
  if (target === from) return result;
  const [item] = result.splice(from, 1);
  result.splice(target, 0, item as T);
  return result;
}
