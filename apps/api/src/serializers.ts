import type { UserSettings } from '@numee/db';
import type { UserSettingsOutput } from '@numee/shared';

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
