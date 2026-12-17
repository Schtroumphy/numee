/**
 * Préférence de vue des objectifs (ADR 0013). Seul module autorisé à toucher `localStorage` :
 * clé `numee.goals.view.<userId>`, valeur `board` | `list`, aucune donnée d'authentification.
 * Non effacée à la déconnexion (réglage d'affichage).
 */
export type GoalsView = 'board' | 'list';

const KEY_PREFIX = 'numee.goals.view.';

export function readGoalsView(userId: string): GoalsView {
  try {
    const value = window.localStorage.getItem(`${KEY_PREFIX}${userId}`);
    return value === 'list' ? 'list' : 'board';
  } catch {
    return 'board';
  }
}

export function writeGoalsView(userId: string, view: GoalsView): void {
  try {
    window.localStorage.setItem(`${KEY_PREFIX}${userId}`, view);
  } catch {
    // Stockage indisponible ou plein : la préférence reste en mémoire pour la session.
  }
}
