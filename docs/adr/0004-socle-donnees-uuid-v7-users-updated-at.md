# ADR 0004 — Socle de données : UUID v7, users, updated_at, email, base de test

- **Statut** : proposé
- **Date** : 2026-12-16
- **Tâche** : numee-rgv.4

## Contexte

`packages/db` pose le schéma Drizzle sur PostgreSQL 16 (PRD §8.3, §8.4) : tables `users` et `user_settings`, migrations, seed. Les identifiants sont des UUID v7, chaque table métier porte `user_id`, l'authentification sera assurée par Better Auth (tâche ultérieure). Postgres 16 n'a pas de fonction `uuidv7()` native (arrive en PG 18). Aucune déviation de la stack du PRD, mais plusieurs choix structurants s'imposent.

## Décision

1. **UUID v7 généré côté application.** Colonne `uuid` Postgres, valeur produite par `$defaultFn` Drizzle avec la fonction `v7` du paquet `uuid`, via un helper unique `idColumn()` (`src/schema/columns.ts`). Pas de `gen_random_uuid()` (v4), pas de fonction SQL maison. Conséquence assumée : une insertion SQL brute doit fournir l'`id` ; toute écriture passe par Drizzle ou par Better Auth (configuré pour utiliser le même générateur).
2. **`users` est la table Better Auth.** Colonnes : `id`, `email`, `name` (facultatif, spec), `email_verified` (défaut false), `image`, `created_at`, `updated_at`, de façon à ce que Better Auth s'y branche avec `modelName: 'users'` sans table parallèle. Les tables `session`, `account`, `verification` sont hors périmètre ici et seront ajoutées à `packages/db` par la tâche d'auth, versionnées par drizzle-kit (pas par la CLI Better Auth). Risque noté : Better Auth type `name` comme obligatoire ; l'auth fournira une valeur ou migrera la colonne.
3. **`updated_at` par trigger Postgres.** Fonction `set_updated_at()` (`clock_timestamp()`) et un trigger `BEFORE UPDATE` par table, écrits dans une migration SQL personnalisée (drizzle-kit `--custom`). Un trigger couvre aussi les écritures hors ORM (Better Auth, SQL manuel). `$onUpdate` Drizzle est écarté (ORM seulement). Un test de structure vérifie que toute table ayant `updated_at` a son trigger : garde-fou pour les futures tables.
4. **Email unique insensible à la casse** par index unique sur `lower(email)` (pas d'extension `citext`, donc aucun prérequis sur l'image Postgres). Le seed et l'auth normalisent aussi l'email en minuscules.
5. **Base de test dédiée `numee_test`.** Un `globalSetup` Vitest la crée si besoin (connexion d'administration à la base `postgres`), applique les migrations, et chaque fichier de test nettoie ses données. Le client de test refuse toute URL dont le nom de base ne se termine pas par `_test`. URL fournie par `TEST_DATABASE_URL` (défaut dérivé de `DATABASE_URL`). Une base dédiée plutôt que des transactions : les contraintes, triggers et migrations se testent en conditions réelles et les erreurs d'unicité ne cassent pas une transaction englobante.
6. **Valeurs par défaut de `user_settings` dans `packages/domain`.** Constantes pures `DEFAULT_USER_SETTINGS` (Europe/Paris, lundi, bilan dimanche, seuil 12, points 1 par type, PRD §5.1). `packages/db` en dépend pour déclarer les `default` SQL du schéma et le seed ; un test d'intégration vérifie que les défauts SQL de la base migrée égalent les constantes du domaine (source unique, pas de dérive). La règle de l'événement externe (1 point par tranche de 2 h) reste une règle de calcul du domaine, non stockée.
7. **Pilote `pg`** (node-postgres) avec `drizzle-orm/node-postgres` : le plus répandu, codes d'erreur Postgres (`23505`, `ECONNREFUSED`) exploitables pour les messages français. **Exécution TS** par `tsx`, chargement de `.env` par `node --env-file-if-exists` (pas de dotenv, cf. ADR 0003).

## Conséquences

- Ordre temporel des ids garanti (index B-tree favorables) ; dépendance ajoutée : `uuid`.
- `@numee/db` dépend de `@numee/domain` (sens autorisé : le domaine ne dépend de rien).
- Chaque nouvelle table doit utiliser `idColumn()`, `timestamps()`, `userIdColumn()` et déclarer son trigger ; les tests de structure échouent sinon.
- `deploy:local` exécutera `pnpm db:migrate` dans l'image api (rgv.5) : le dossier `drizzle/` devra y être copié.
- Les clés de `load_points` suivent le PRD §5.1 ; leur rapprochement avec les types d'items du §8.4 se fera dans l'epic des items.

## Écarts assumés (revue de code)

- **`LOAD_ITEM_TYPES` vs PRD §8.4** : les clés de points de charge suivent le PRD §5.1 et incluent `wish` et `chore`, absents (sans points) de la liste des types du §8.4. L'écart est connu et sera rapproché dans l'epic des items, qui tranchera le jeu définitif de types.
- **Duplication des défauts de `user_settings`** : les `default` SQL du schéma répètent `DEFAULT_USER_SETTINGS` (une migration SQL ne peut pas importer une constante TypeScript). Le risque de dérive est couvert par le test d'intégration qui compare les défauts de la base migrée aux constantes du domaine.
