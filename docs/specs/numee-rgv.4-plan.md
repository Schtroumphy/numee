# Plan technique — numee-rgv.4 : packages/db (Drizzle, users, user_settings, seed)

Décisions structurantes : ADR 0004 (`docs/adr/0004-socle-donnees-uuid-v7-users-updated-at.md`). Spec : `docs/specs/numee-rgv.4.md`, brief : `docs/specs/numee-rgv.4-brief.md`.

## Schéma

- `users` : `id` uuid v7 PK, `email` text non nul, `name` text nul, `email_verified` bool défaut false, `image` text nul, `created_at`/`updated_at` timestamptz non nuls défaut `now()`. Index unique `users_email_lower_uq` sur `lower(email)`.
- `user_settings` : `id` uuid v7 PK, `user_id` uuid non nul, unique (donc indexé), FK `users(id)` `ON DELETE CASCADE`, `timezone` text défaut `Europe/Paris`, `week_start` smallint (1 = lundi, 1 à 7, CHECK), `review_day` smallint (7 = dimanche, CHECK 1 à 7), `load_threshold` smallint défaut 12 (CHECK > 0), `load_points` jsonb non nul défaut `{appointment:1,outing:1,todo:1,sport:1}`, timestamps.
- `set_updated_at()` + trigger `BEFORE UPDATE` sur chaque table.

Pas de Row Level Security ; `user_id` présent partout pour l'autoriser plus tard.

## Étapes ordonnées (un commit gitmoji par étape, `Refs: numee-rgv.4`)

1. **Domaine : constantes de réglages.** `packages/domain/src/settings.ts` : `LOAD_ITEM_TYPES`, `DEFAULT_USER_SETTINGS`, types ; export dans `index.ts` ; `vitest.config.ts` + `settings.test.ts` (valeurs PRD, points entiers 0 à 5). Script `test` du paquet.
2. **Dépendances et scripts `packages/db`.** `drizzle-orm`, `pg`, `uuid`, `@numee/domain` (workspace) ; dev : `drizzle-kit`, `tsx`, `vitest`, `@types/pg`. Vérifier compatibilité (TS 6, Node 22) et `pnpm approve-builds` (esbuild). Scripts : `db:generate`, `db:migrate`, `db:seed`, `test`, `test:int`. Scripts racine : `db:migrate`, `db:seed`, `db:generate`, `test` (tools + paquets), `test:int`.
3. **Helpers de colonnes et UUID v7.** `src/schema/columns.ts` (`idColumn`, `timestamps`, `userIdColumn`) ; test unitaire : version 7, variant RFC, ordre croissant.
4. **Schéma.** `src/schema/{users,user-settings,index}.ts`, `src/index.ts` exporte schéma et types (`User`, `NewUser`, `UserSettings`...). `drizzle.config.ts`.
5. **Migrations.** `drizzle-kit generate` pour les tables ; migration `--custom` pour `set_updated_at()` et triggers ; `drizzle/` committé ; `.prettierignore` pour `drizzle/meta`.
6. **Client et erreurs françaises.** `src/env.ts` (lecture/validation `DATABASE_URL`), `src/client.ts`, `src/errors.ts` (traduction : variable absente, connexion refusée/ENOTFOUND, base non migrée) ; tests unitaires des messages.
7. **`db:migrate`.** `src/migrate.ts` (migrator Drizzle, journal `__drizzle_migrations` donc idempotent, exit 0/1, sans trace brute).
8. **Seed.** `src/seed.ts` : refus si `NODE_ENV=production`, vérification table `users` (`to_regclass`) sinon « Base non migrée... », compte de démo `demo@numee.local` (sans identifiants, mot de passe via l'auth plus tard) et `user_settings` aux défauts du domaine, `onConflictDoNothing`. Commentaire listant les étapes à ajouter par epic (domaines par défaut §3, mois exemple).
9. **Tests d'intégration.** `vitest.int.config.ts` (`fileParallelism: false`, `globalSetup`), `test/global-setup.ts` (crée `numee_test`, migre ; échec en français si Postgres injoignable, jamais ignoré), `test/helpers.ts` (garde `_test`, nettoyage). Fichiers ci-dessous.
10. **Env et docs.** `.env.example` : `TEST_DATABASE_URL`. Doc vivante `docs/increments/numee-rgv.4-.../index.html` + index, `docs/architecture/index.html` (modèle de données) : confiée au documentaliste en phase wrap.

## Tests d'intégration (`packages/db/test/`)

- `migrate.int.test.ts` : base vide migrée, tables, contraintes et index présents (`pg_indexes`, `pg_constraint`) ; seconde migration sans changement.
- `ids-timestamps.int.test.ts` : id v7 sur chaque table, `created_at` renseigné, `updated_at` augmente après `UPDATE`.
- `user-settings.int.test.ts` : défauts SQL = `DEFAULT_USER_SETTINGS` ; unicité `user_id`, NOT NULL, cascade à la suppression de l'utilisateur ; CHECK.
- `users.int.test.ts` : doublon d'email refusé en variant la casse.
- `seed.int.test.ts` : deux exécutions, un seul compte et un seul jeu de réglages ; refus en production.
- `errors.int.test.ts` : `DATABASE_URL` absent et base injoignable (port fermé) donnent code non nul et message français sans stack (exécution du script en processus enfant).
- `structure.int.test.ts` (garde-fou) : toute table du schéma `public` (hors journal des migrations) a `id` uuid, `created_at`, `updated_at` et son trigger ; toute table métier (hors `users`) a `user_id` NOT NULL, indexé, avec FK vers `users`.
- **`isolation.int.test.ts` (CA8)** : crée A et B avec leurs réglages (valeurs différentes) ; lecture filtrée par `user_id` ne renvoie que les siens ; suppression de A laisse B intact (utilisateur et réglages). Le repository filtré arrivera en rgv.5, qui réutilisera ce test comme modèle.

## Couverture des critères

| CA  | Étape   | Vérification                                                                                                       |
| --- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| CA1 | 4, 5, 7 | `migrate.int.test.ts` : tables, contraintes, index sur base vide, exit 0 ; vérification manuelle `pnpm db:migrate` |
| CA2 | 7       | `migrate.int.test.ts` : double exécution, journal inchangé, exit 0                                                 |
| CA3 | 3, 5    | unitaire UUID v7 ; `ids-timestamps.int.test.ts` (id v7, `created_at`, trigger `updated_at`)                        |
| CA4 | 1, 4    | `user-settings.int.test.ts` : défauts = constantes du domaine, `user_id` unique/non nul/indexé/cascade             |
| CA5 | 4, 5    | `users.int.test.ts` : `A@x.fr` puis `a@X.fr` refusé (code 23505)                                                   |
| CA6 | 8       | `seed.int.test.ts` : idempotence, garde production, base non migrée                                                |
| CA7 | 6, 7, 8 | tests unitaires des messages + `errors.int.test.ts` (processus enfant, code non nul, sans stack)                   |
| CA8 | 9       | `isolation.int.test.ts` + `structure.int.test.ts`                                                                  |

Objectif de qualité : `pnpm check`, `pnpm test`, `pnpm test:int` verts avant la revue ; couverture des constantes du domaine à 100 %.

## Risques

- **Compatibilité des versions** (TS 6, drizzle-kit, vitest 5, pnpm 12) : vérifier à l'étape 2 avant d'épingler ; build natif esbuild à approuver.
- **Port 5432 occupé** par une autre instance (Supabase `growme`) : `pnpm dev` utilise `POSTGRES_PORT` ; documenter, et `test:int` indique la cause en français.
- **Test d'intégration sans Postgres** : échec explicite, pas de skip silencieux. Prérequis : `pnpm dev` (ou `docker compose up -d --wait db`).
- **Mauvaise base visée** : garde sur le suffixe `_test` pour tout nettoyage.
- **Better Auth** : `name` obligatoire côté auth, ids UUID v7 à injecter ; traité par la tâche d'auth (ADR 0004 §2).
- **`deploy:local`** : `db:migrate` dans l'image api dépend de rgv.5 (copie de `drizzle/` et de `packages/db`).
- **Clés `load_points`** (appointment/outing/todo/sport) à rapprocher des types d'items §8.4 (todo, wish, sport, outing, chore) à l'epic items ; défaut documenté.
- **Dérive des défauts** SQL / domaine : couverte par un test.
- **Lint/Prettier** : vérifier que `eslint.config.mjs` couvre les `.ts` ajoutés, ignorer `drizzle/meta` (Prettier) et les sorties générées.
- Ne pas embarquer `.beads/issues.jsonl` ni `AGENTS.md` dans les commits.
