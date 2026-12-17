import type { GoalStatus } from '@numee/domain';
import type { AnnualGoal, LifeDomain, UserSettings } from '@numee/db';
import type { AnnualGoalOutput, LifeDomainOutput, UserSettingsOutput } from '@numee/shared';

/** Ligne `user_settings` -> réponse d'API (sans `user_id`, dates en ISO 8601). */
export function toUserSettingsOutput(row: UserSettings): UserSettingsOutput {
  return {
    id: row.id,
    timezone: row.timezone,
    weekStart: row.weekStart,
    reviewDay: row.reviewDay,
    loadThreshold: row.loadThreshold,
    loadPoints: row.loadPoints,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Ligne `life_domains` -> réponse d'API (sans `user_id`, dates en ISO 8601). */
export function toLifeDomainOutput(row: LifeDomain): LifeDomainOutput {
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Ligne `annual_goals` -> réponse d'API : jamais `user_id` ni le chemin disque, mais `imageUrl`. */
export function toAnnualGoalOutput(row: AnnualGoal): AnnualGoalOutput {
  const version = row.imagePath ? (row.imagePath.split('/').pop() ?? '').split('.')[0] : null;
  return {
    id: row.id,
    year: row.year,
    domainId: row.domainId,
    title: row.title,
    description: row.description,
    progress: row.progress,
    imageUrl: version ? `/annual-goals/${row.id}/image?v=${version}` : null,
    status: goalStatusOf(row.status),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** La colonne `status` est un texte contraint par CHECK : on le ramène au type du domaine. */
export function goalStatusOf(value: string): GoalStatus {
  return value === 'archived' ? 'archived' : 'active';
}
