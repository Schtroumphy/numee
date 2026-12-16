import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { idColumn, timestamps, userIdColumn } from './columns.js';
import { users } from './users.js';

/** Bornes alignées sur `createLifeDomainSchema` (`@numee/shared`). */
const NAME_MAX = 40;
const EMOJI_MAX = 16;
/** `btrim` seul ne retire que les espaces : on retire aussi tabulations et retours à la ligne. La borne s'applique aussi à la valeur brute (migration 0006). */
const BLANKS = String.raw`E' \t\r\n'`;

/** Domaines de vie (Santé, Voyages…) propres à chaque utilisatrice, ordonnés par `position`. */
export const lifeDomains = pgTable(
  'life_domains',
  {
    id: idColumn(),
    userId: userIdColumn(() => users.id),
    name: text('name').notNull(),
    emoji: text('emoji'),
    /** Entier dense 0..n-1 tenu par le repository ; pas d'unicité (réordonnancement atomique). */
    position: integer('position').notNull(),
    ...timestamps(),
  },
  (table) => [
    index('life_domains_user_id_idx').on(table.userId),
    // Cible de la clé étrangère composite de `annual_goals` (un objectif ne peut viser qu'un domaine du même compte).
    uniqueIndex('life_domains_user_id_id_uq').on(table.userId, table.id),
    index('life_domains_user_id_position_idx').on(table.userId, table.position),
    check(
      'life_domains_name_ck',
      sql`char_length(${table.name}) <= ${sql.raw(String(NAME_MAX))} and char_length(btrim(${table.name}, ${sql.raw(BLANKS)})) between 1 and ${sql.raw(String(NAME_MAX))}`,
    ),
    check(
      'life_domains_emoji_ck',
      sql`${table.emoji} is null or char_length(${table.emoji}) between 1 and ${sql.raw(String(EMOJI_MAX))}`,
    ),
    check('life_domains_position_ck', sql`${table.position} >= 0`),
  ],
);

export type LifeDomain = typeof lifeDomains.$inferSelect;
export type NewLifeDomain = typeof lifeDomains.$inferInsert;
