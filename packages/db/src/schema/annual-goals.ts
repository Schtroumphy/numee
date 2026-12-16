import { GOAL_STATUSES, PROGRESS_MAX, PROGRESS_MIN, YEAR_MAX, YEAR_MIN } from '@numee/domain';
import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, smallint, text, uuid } from 'drizzle-orm/pg-core';
import { idColumn, timestamps, userIdColumn } from './columns.js';
import { lifeDomains } from './life-domains.js';
import { users } from './users.js';

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 2000;
const IMAGE_PATH_MAX = 255;
/** `btrim` seul ne retire que les espaces : on retire aussi tabulations et retours à la ligne. La borne s'applique aussi à la valeur brute (migration 0006). */
const BLANKS = String.raw`E' \t\r\n'`;

/**
 * Grammaire des chemins d'image relatifs (ADR 0011 §7) : segments `[A-Za-z0-9_-]+` séparés par `/`,
 * points autorisés à l'intérieur d'un segment seulement. Identique à `UPLOAD_PATH_PATTERN` (API).
 */
const SEGMENT = String.raw`[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*`;
const IMAGE_PATH_REGEX = `^${SEGMENT}(/${SEGMENT})*$`;

const statusList = GOAL_STATUSES.map((status) => `'${status}'`).join(', ');

/** Objectifs annuels, rattachés à un domaine de la même utilisatrice (clé étrangère composite). */
export const annualGoals = pgTable(
  'annual_goals',
  {
    id: idColumn(),
    userId: userIdColumn(() => users.id),
    year: smallint('year').notNull(),
    domainId: uuid('domain_id').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    progress: smallint('progress').notNull().default(PROGRESS_MIN),
    imagePath: text('image_path'),
    status: text('status').notNull().default('active'),
    ...timestamps(),
  },
  (table) => [
    foreignKey({
      name: 'annual_goals_domain_fk',
      columns: [table.userId, table.domainId],
      foreignColumns: [lifeDomains.userId, lifeDomains.id],
    }).onDelete('restrict'),
    index('annual_goals_user_id_idx').on(table.userId),
    index('annual_goals_user_id_year_status_idx').on(table.userId, table.year, table.status),
    index('annual_goals_user_id_domain_id_idx').on(table.userId, table.domainId),
    check(
      'annual_goals_year_ck',
      sql`${table.year} between ${sql.raw(String(YEAR_MIN))} and ${sql.raw(String(YEAR_MAX))}`,
    ),
    check(
      'annual_goals_title_ck',
      sql`char_length(${table.title}) <= ${sql.raw(String(TITLE_MAX))} and char_length(btrim(${table.title}, ${sql.raw(BLANKS)})) between 1 and ${sql.raw(String(TITLE_MAX))}`,
    ),
    check(
      'annual_goals_description_ck',
      sql`${table.description} is null or char_length(${table.description}) <= ${sql.raw(String(DESCRIPTION_MAX))}`,
    ),
    check(
      'annual_goals_progress_ck',
      sql`${table.progress} between ${sql.raw(String(PROGRESS_MIN))} and ${sql.raw(String(PROGRESS_MAX))}`,
    ),
    check('annual_goals_status_ck', sql`${table.status} in (${sql.raw(statusList)})`),
    check(
      'annual_goals_image_path_ck',
      sql`${table.imagePath} is null or (char_length(${table.imagePath}) <= ${sql.raw(String(IMAGE_PATH_MAX))} and ${table.imagePath} ~ ${sql.raw(`'${IMAGE_PATH_REGEX}'`)})`,
    ),
  ],
);

export type AnnualGoal = typeof annualGoals.$inferSelect;
export type NewAnnualGoal = typeof annualGoals.$inferInsert;
