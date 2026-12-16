import { sql } from 'drizzle-orm';
import { check, jsonb, pgTable, smallint, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { DEFAULT_USER_SETTINGS, type LoadPoints } from '@numee/domain';
import { idColumn, timestamps, userIdColumn } from './columns.js';
import { users } from './users.js';

const defaults = DEFAULT_USER_SETTINGS;

export const userSettings = pgTable(
  'user_settings',
  {
    id: idColumn(),
    userId: userIdColumn(() => users.id),
    timezone: text('timezone').notNull().default(defaults.timezone),
    /** 1 = lundi … 7 = dimanche. */
    weekStart: smallint('week_start').notNull().default(defaults.weekStart),
    /** 1 = lundi … 7 = dimanche. */
    reviewDay: smallint('review_day').notNull().default(defaults.reviewDay),
    loadThreshold: smallint('load_threshold').notNull().default(defaults.loadThreshold),
    loadPoints: jsonb('load_points')
      .$type<LoadPoints>()
      .notNull()
      .default(sql.raw(`'${JSON.stringify(defaults.loadPoints)}'::jsonb`)),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex('user_settings_user_id_uq').on(table.userId),
    check('user_settings_week_start_ck', sql`${table.weekStart} between 1 and 7`),
    check('user_settings_review_day_ck', sql`${table.reviewDay} between 1 and 7`),
    check('user_settings_load_threshold_ck', sql`${table.loadThreshold} > 0`),
  ],
);

export type UserSettings = typeof userSettings.$inferSelect;
export type NewUserSettings = typeof userSettings.$inferInsert;
