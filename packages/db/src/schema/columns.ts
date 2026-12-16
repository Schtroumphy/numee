import { timestamp, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';

/** Génère un identifiant UUID v7 (ordonné dans le temps). */
export function generateId(): string {
  return uuidv7();
}

/** Clé primaire `id` en UUID v7, générée côté application (ADR 0004 §1). */
export const idColumn = () => uuid('id').primaryKey().$defaultFn(generateId);

/** Colonnes `created_at` / `updated_at` ; `updated_at` est tenu par trigger (ADR 0004 §3). */
export const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Colonne `user_id` non nulle, clé étrangère vers `users.id` avec suppression en cascade.
 * La cible est passée en fonction pour éviter un import circulaire avec `users.ts`.
 */
export const userIdColumn = (usersId: () => AnyPgColumn) =>
  uuid('user_id').notNull().references(usersId, { onDelete: 'cascade' });
