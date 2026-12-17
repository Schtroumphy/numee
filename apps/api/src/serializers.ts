import type { LifeDomain, UserSettings } from '@numee/db';
import type { LifeDomainOutput, UserSettingsOutput } from '@numee/shared';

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
