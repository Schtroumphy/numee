# Brief de contexte — numee-rgv.4 : packages/db (Drizzle, migrations, UUID v7, users, user_settings, seed)

Branche : `feature/numee-rgv.4-packages-db-drizzle` · Epic : numee-rgv (Socle P0) · Dépend de rgv.3 (fait) · Débloque : rgv.5 (API Fastify, repository filtré par `user_id`).

## 1. Existant

- `packages/db` : squelette (`package.json` `@numee/db` avec seul script `typecheck`, `src/index.ts` = `export {}`, `tsconfig.json` étend `tsconfig.base.json` : strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `moduleResolution: Bundler`, `noEmit`).
- `packages/shared`, `packages/domain` : squelettes vides (pas de Zod). Aucune dépendance Drizzle, `pg`/`postgres`, Better Auth, `uuid`.
- Racine : pas de script `db:migrate`, `db:seed`, `test`, `test:int`. Scripts existants : `typecheck`, `lint`, `format`, `check`, `test:tools` (`vitest run tools`), `db:backup`, `db:restore`, `dev`, `deploy:local`.
- Postgres 16 : `docker-compose.yml` (service `db`, volume `pgdata`, healthcheck) ; `docker-compose.override.yml` publie `127.0.0.1:${POSTGRES_PORT}` et `pnpm dev` lance `docker compose up -d --wait db`.
- `.env.example` : `POSTGRES_*`, `DATABASE_URL=postgresql://numee:numee_dev_password@localhost:5432/numee`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. Le `.env` est lu par `tools/lib/env.mjs` (`parseEnv`, pas de dotenv).
- `tools/deploy-local.mjs` : si le script racine `db:migrate` existe, exécute `docker compose run --rm api pnpm db:migrate` (le script doit donc aussi exister dans `apps/api` ou être joignable depuis l'image api ; voir §5). Le `docker/api.Dockerfile` n'est pas validé (rgv.5).
- ADR 0001 à 0003 ; aucun ADR sur la DB ou l'auth. Aucune doc vivante antérieure sur ce sujet.

## 2. Contraintes (PRD §8.1, §8.3, §8.4)

- Drizzle ORM + drizzle-kit, PostgreSQL 16. Pilote : `pg` ou `postgres` (à trancher, ADR).
- `id` UUID v7 sur toutes les tables ; `created_at`, `updated_at` (timestamptz, non nuls, défaut `now()`).
- `user_id` FK non nulle **indexée** sur chaque table métier (`user_settings` ; `users` porte son propre `id`).
- Tables métier de cette tâche : `users`, `user_settings` (timezone, week_start, review_day, load_threshold, load_points json). `life_domains` etc. : epics suivants (le seed « domaines par défaut / mois exemple » est à étendre « au fil des epics »).
- Schéma compatible RLS futur (colonne `user_id` partout, pas de jointure requise pour filtrer).
- TypeScript strict, textes de messages en français, aucun secret en dur.

## 3. Décision à documenter (ADR 0004)

1. **Génération UUID v7** : côté applicatif (paquet `uuid` v7 ou implémentation Node) via `$defaultFn` Drizzle, car Postgres 16 n'a pas `uuidv7()` natif (arrive en PG 18). Colonne `uuid` Postgres. Ne pas utiliser `gen_random_uuid()` (v4).
2. **Better Auth vs `users`** : Better Auth génère ses tables (`user`, `session`, `account`, `verification`). Option recommandée : `users` est la table Better Auth (mapping via `modelName: 'users'` + champs additionnels), `session`/`account`/`verification` sont déclarées dans le schéma Drizzle de `packages/db` (schéma versionné par drizzle-kit, pas par la CLI Better Auth) avec `user_id` indexé, ids UUID v7 (`advanced.database.generateId`/`useNumberId` désactivé, générateur fourni côté auth). Le branchement Better Auth lui-même est livré avec l'API/l'auth (hors rgv.4) : ici seulement les tables compatibles. À valider contre la version de Better Auth installée (noms de colonnes attendus : `email_verified`, `image`, etc.).
3. `user_settings` : 1 ligne par utilisateur (`user_id` unique + indexé). Valeurs par défaut (PRD §6/§7 à relire : timezone `Europe/Paris`, `week_start` lundi, `review_day`, `load_threshold`, `load_points` par type) définies dans `packages/domain` (constantes pures) et réutilisées par le seed ; ne pas dupliquer des règles métier dans `db`. Valeurs précises non tranchées → défaut documenté + label `a-confirmer`.

## 4. Fichiers à créer / modifier

Créer dans `packages/db` :

- `drizzle.config.ts` (schéma `src/schema/*`, sortie `drizzle/`, `DATABASE_URL`).
- `src/schema/{users,auth,user-settings,index}.ts`, `src/schema/columns.ts` (helpers `id` v7, `timestamps`, `userId`).
- `src/client.ts` (création du client depuis `DATABASE_URL`, lecture de l'env, erreur française si absente).
- `src/migrate.ts` (applique `drizzle/` ; point d'entrée du script `db:migrate`), `src/seed.ts` (idempotent : compte de démo via hash mot de passe compatible Better Auth ou, à défaut, utilisateur sans credential tant que l'auth n'est pas branchée ; `user_settings` par défaut).
- `drizzle/` (migration SQL générée, committée) + `drizzle/meta`.
- Tests : `src/**/*.test.ts` unitaires (helpers), `test/*.int.test.ts` (intégration), `vitest.config.ts`, `vitest.int.config.ts`.
- Fichier `.env` lu : prévoir chargement via `node --env-file-if-exists` ou `tools/lib/env.mjs` (pas de dotenv, cf. ADR 0003).

Modifier :

- `packages/db/package.json` : dépendances (`drizzle-orm`, `drizzle-kit`, pilote, `uuid` ou équivalent, `tsx` si exécution TS), scripts `db:generate`, `db:migrate`, `db:seed`, `test`, `test:int`, exports.
- `package.json` racine : `db:migrate` (`pnpm --filter @numee/db db:migrate`), `db:seed`, `db:generate`, `test:int`, `test` (agrège tools + paquets).
- `.env.example` : éventuelle `TEST_DATABASE_URL` (base dédiée aux tests d'intégration).
- `docs/adr/0004-…md`, doc vivante `docs/increments/numee-rgv.4-…/index.html` (+ index), `docs/architecture/index.html` (modèle de données).
- `eslint.config.mjs`/`lint-staged` si besoin pour les `.ts` ajoutés ; `.prettierignore` pour `drizzle/meta`.

## 5. Tests et intégration

- Intégration : Vitest contre le Postgres Docker (`docker compose up -d --wait db`). Utiliser une **base ou un schéma dédié** (`numee_test`, créée par un global setup) pour ne jamais toucher aux données de dev. Cas : migration appliquée sur base vide ; idempotence de `db:migrate` ; `users`/`user_settings` contraintes (email unique, `user_id` non nul, FK `ON DELETE CASCADE`) ; index `user_id` présents (interrogation de `pg_indexes`) ; ids de type UUID v7 (version nibble = 7, ordre croissant dans le temps) ; seed idempotent (2 exécutions = même état) ; `updated_at` mis à jour sur modification.
- Unitaires : helper UUID v7, validation de l'environnement.
- Test d'isolation `user_id` : le repository est livré en rgv.5 ; ici, poser le jeu de données et un test de structure (tout table métier a `user_id` NOT NULL + index) qui servira de garde-fou pour les futures tables.
- `test:int` doit échouer clairement (message français) si Postgres est injoignable, jamais être ignoré silencieusement.

## 6. Points d'attention

- **`updated_at`** : Postgres n'a pas d'auto-update ; utiliser `$onUpdate(() => new Date())` Drizzle (couvre l'ORM seulement) ou un trigger. Décision à consigner dans l'ADR.
- **Versions** : vérifier la compatibilité des versions disponibles (TypeScript 6, drizzle-kit, Node >= 22, pnpm 12) avant d'épingler ; `pnpm install` peut nécessiter `pnpm approve-builds` (esbuild pour drizzle-kit).
- **Migrations dans Docker** : `deploy-local` appelle `pnpm db:migrate` dans l'image api qui n'embarque `packages/db` qu'après rgv.5 ; s'assurer que `db:migrate` n'échoue pas silencieusement et que le dossier `drizzle/` est copié dans l'image (vérifier `docker/api.Dockerfile`).
- **Sécurité** : le seed ne doit jamais tourner en production sans garde (refuser si `NODE_ENV=production`) ; mot de passe du compte de démo factice, documenté, issu d'une constante de dev.
- **Mono-source de défauts** : les domaines par défaut du seed (🌿 Santé, ✈️ Voyages, 🚀 Carrière, 💰 Finances, 🏡 Maison, 💛 Relations, PRD §3) ne seront insérés que quand `life_domains` existera ; documenter dans le seed les étapes à ajouter par epic.
- **Collisions** : une instance Supabase (`growme`) tourne sur la machine ; vérifier que le port 5432 n'est pas déjà pris avant `docker compose up`.
- Ne pas embarquer `.beads/issues.jsonl` ni `AGENTS.md` dans les commits.
