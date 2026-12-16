import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { idColumn, timestamps, userIdColumn } from './columns.js';
import { users } from './users.js';

/** Sessions Better Auth (ADR 0007 §7) : `user_id` non nul, indexé, supprimé en cascade. */
export const session = pgTable(
  'session',
  {
    id: idColumn(),
    userId: userIdColumn(() => users.id),
    token: text('token').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex('session_token_uq').on(table.token),
    index('session_user_id_idx').on(table.userId),
  ],
);

/** Comptes Better Auth : porte le mot de passe haché (argon2id) du fournisseur « credential ». */
export const account = pgTable(
  'account',
  {
    id: idColumn(),
    userId: userIdColumn(() => users.id),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    ...timestamps(),
  },
  (table) => [
    index('account_user_id_idx').on(table.userId),
    uniqueIndex('account_provider_account_uq').on(table.providerId, table.accountId),
  ],
);

/**
 * Jetons techniques Better Auth. Exception documentée (ADR 0007 §7) : pas de `user_id`
 * (table non métier, jetons identifiés par `identifier`).
 */
export const verification = pgTable(
  'verification',
  {
    id: idColumn(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export type Session = typeof session.$inferSelect;
export type Account = typeof account.$inferSelect;
export type Verification = typeof verification.$inferSelect;
