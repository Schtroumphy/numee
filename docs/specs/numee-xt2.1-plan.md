# Plan technique · numee-xt2.1 · Schéma de l'année

Réfs : spec `numee-xt2.1.md`, brief `numee-xt2.1-brief.md`, ADR 0011 (décisions), ADR 0004/0005/0007/0010. Tâche `db` : pas de route, pas d'UI, pas de service de fichiers. Aucune déviation de stack.

## 1. Réponses aux 13 questions du brief

| #   | Décision                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `status` texte + CHECK `active`/`archived`, pas de `done`                                                                          |
| 2   | FK RESTRICT, `domain_id` NOT NULL ; erreur typée `LifeDomainInUseError` (409 en xt2.2) ; pas d'`archived_at` sur domaine           |
| 3   | FK composite `(user_id, domain_id)` → `life_domains(user_id, id)`, unique `(user_id, id)`                                          |
| 4   | Position entière dense, `reorder(ids[])` atomique, aucune unicité `(user_id, position)`                                            |
| 5   | Nom **non unique**, obligatoire après `btrim`, 1..40 ; titre 1..120                                                                |
| 6   | `year` smallint CHECK 2000..2100 ; aucune colonne `carried_from_goal_id`                                                           |
| 7   | Chemin `<userId>/<nom-généré>.<ext>` recommandé (généré par xt2.3) ; ici seule la grammaire est imposée                            |
| 8   | CHECK SQL **et** validation applicative, grammaire identique                                                                       |
| 9   | Seed : 6 domaines pour `demo@numee.local`, idempotent ; pas d'objectifs d'exemple ni d'image                                       |
| 10  | Constantes dans `packages/domain`, schémas Zod dans `packages/shared`, tests de parité                                             |
| 11  | `UPLOADS_DIR` défaut `./uploads` résolu depuis la racine du dépôt ; création + test d'écriture au démarrage du serveur             |
| 12  | Pas de seuil chiffré en db/api ; le domaine reste ≥ 90 % (nouvelles constantes et fonctions couvertes à 100 %)                     |
| 13  | `migrate.int`, `seed.int`, `structure.int` n'ont **aucun** compte figé (`arrayContaining`) : à compléter, pas à corriger (voir §5) |

## 2. Étapes et commits (un commit par étape, `Refs: numee-xt2.1`, trailer Co-Authored-By)

Types valides : `feat ✨`, `fix 🐛`, `db 🗃`, `config 🔧`, `test ✅`, `docs 📝`. En-têtes ≤ 72 caractères.

| #   | Commit                                                                   | Contenu                                                    |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| 0   | `📝 docs(docs): planifier le schéma de l'année et l'ADR 0011`            | ce plan, ADR 0011                                          |
| 1   | `✨ feat(domain): constantes de l'année (statuts, bornes, domaines)`     | §3.1                                                       |
| 2   | `✨ feat(shared): schémas Zod des domaines et objectifs`                 | §3.2                                                       |
| 3   | `🗃 db(db): tables life_domains et annual_goals (migration 0004)`         | §3.3 (schéma + migration générée + snapshot + `cleanData`) |
| 4   | `🗃 db(db): triggers updated_at des tables de l'année (0005)`             | §3.4 migration `--custom`                                  |
| 5   | `✅ test(db): contraintes, FK, cascade, isolation des tables de l'année` | tests §5.1 (testeur)                                       |
| 6   | `🗃 db(db): domaines par défaut dans le seed de démo`                     | §3.5                                                       |
| 7   | `✨ feat(api): chemins d'upload sûrs (resolveUploadPath)`                | §3.6                                                       |
| 8   | `🔧 config(api): lire et valider UPLOADS_DIR`                            | §3.7                                                       |
| 9   | `✨ feat(api): repository des domaines de vie`                           | §3.8                                                       |
| 10  | `✨ feat(api): repository des objectifs annuels`                         | §3.9                                                       |
| 11  | `✅ test(api): isolation des repositories de l'année`                    | tests §5.2 (testeur)                                       |
| 12  | `📝 docs(docs): incrément xt2.1 et architecture`                         | documentaliste                                             |

Les tests de chaque étape de code peuvent être commités avec l'étape quand elle les contient (tests unitaires domaine, shared, uploads, env : même commit que le code). Les tests d'intégration sont écrits par le testeur en parallèle à partir de §3 et §4 et commités aux étapes 5 et 11. Le type `fix` n'est pas prévu ; s'il le devenait, il exigerait 🐛.

## 3. Fichiers et signatures exactes

### 3.1 `packages/domain` (étape 1)

Créer `src/year.ts` (+ `src/year.test.ts`), exporter depuis `src/index.ts` (`export * from './year.js'`).

```ts
export const GOAL_STATUSES = ['active', 'archived'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const PROGRESS_MIN = 0;
export const PROGRESS_MAX = 100;
export const YEAR_MIN = 2000;
export const YEAR_MAX = 2100;
export interface DefaultLifeDomain {
  readonly name: string;
  readonly emoji: string;
}
/** Ordre = position 0..5. */
export const DEFAULT_LIFE_DOMAINS: readonly DefaultLifeDomain[]; // gelé, profondément
// Santé 🌿, Voyages ✈️, Carrière 🚀, Finances 💰, Maison 🏡, Relations 💛
export function isValidProgress(value: number): boolean; // Number.isInteger && 0..100
export function isValidGoalYear(value: number): boolean; // Number.isInteger && 2000..2100
export function isGoalStatus(value: unknown): value is GoalStatus;
```

Tests : valeurs limites (-1, 0, 100, 101, 12.5, NaN, Infinity, `'5'`), liste exacte des 6 domaines, immutabilité (`Object.isFrozen`), statuts.

### 3.2 `packages/shared` (étape 2)

Créer `src/year.ts` (+ `year.test.ts`), exporter dans `src/index.ts`. Constantes (répétées, car le domaine est devDependency) :
`LIFE_DOMAIN_NAME_MAX = 40`, `LIFE_DOMAIN_EMOJI_MAX = 16`, `GOAL_TITLE_MAX = 120`, `GOAL_DESCRIPTION_MAX = 2000`, `GOAL_PROGRESS_MIN = 0`, `GOAL_PROGRESS_MAX = 100`, `GOAL_YEAR_MIN = 2000`, `GOAL_YEAR_MAX = 2100`, `GOAL_STATUS_VALUES = ['active','archived'] as const`.

Schémas (tous les schémas d'entrée sont `.strict()` : `userId`, `position`, `status`, `imagePath`, `id` inconnus → rejetés) :

- `lifeDomainSchema` : `{ id: string, name: string, emoji: string | null, position: number(int), createdAt: string, updatedAt: string }` (sans `user_id`) ; `type LifeDomainOutput`.
- `createLifeDomainSchema` : `{ name: string.trim().min(1,'Le nom du domaine est obligatoire.').max(40,'Le nom du domaine est trop long (40 caractères maximum).'), emoji?: string | null }`. Emoji : trim, chaîne vide ou espaces → `null`, `max(16)` sinon (« L'emoji est trop long. »). `type CreateLifeDomainInput`.
- `updateLifeDomainSchema` : `createLifeDomainSchema.partial().strict()`, au moins un champ (refine « Aucune modification fournie. »). `type UpdateLifeDomainInput`.
- `reorderLifeDomainsSchema` : `{ ids: z.array(z.string().uuid()).min(1) }` sans doublon (« Liste de domaines invalide. »). `type ReorderLifeDomainsInput`.
- `annualGoalSchema` : `{ id, year: int, domainId: string, title, description: string|null, progress: int, imagePath: string|null, status: 'active'|'archived', createdAt, updatedAt }` ; `type AnnualGoalOutput`.
- `createAnnualGoalSchema` : `{ year: int 2000..2100 (« L'année est obligatoire. » si absente ; « L'année doit être comprise entre 2000 et 2100. »), domainId: uuid (« Le domaine est obligatoire. »), title: trim min 1 (« Le titre de l'objectif est obligatoire. ») max 120, description?: string|null (trim, vide → null, max 2000) }`. `progress`, `status`, `imagePath` **absents** (création : 0, `active`, null). `type CreateAnnualGoalInput`.
- `updateAnnualGoalSchema` : partial strict de `{ year, domainId, title, description, progress }` ; `progress` : `z.number().int().min(0).max(100)` avec message « La progression doit être un entier entre 0 et 100. » pour -1, 101, 12.5. `type UpdateAnnualGoalInput`.

Test de parité `src/year-parity.test.ts` : constantes shared = constantes domain (`GOAL_STATUSES`, bornes), sur le modèle de `load-types-parity.test.ts`.

### 3.3 `packages/db` : schéma (étape 3)

Créer `src/schema/life-domains.ts` et `src/schema/annual-goals.ts`, ajouter à `src/schema/index.ts` (dans cet ordre : life-domains puis annual-goals, après `user-settings`). Les CHECK interpolent les constantes du domaine via `sql.raw` (jamais de nombre en dur divergent). Générer : `pnpm --filter @numee/db exec drizzle-kit generate` → `drizzle/0004_<nom>.sql` + snapshot ; relire le SQL (voir §6 risque 1).

**Table `life_domains`** (export `lifeDomains`, types `LifeDomain`, `NewLifeDomain`)

| Colonne                    | Type                 | Contraintes                                |
| -------------------------- | -------------------- | ------------------------------------------ |
| `id`                       | uuid PK              | `idColumn()`                               |
| `user_id`                  | uuid NOT NULL        | `userIdColumn(() => users.id)`, FK CASCADE |
| `name`                     | text NOT NULL        |                                            |
| `emoji`                    | text NULL            |                                            |
| `position`                 | integer NOT NULL     | pas de défaut SQL                          |
| `created_at`, `updated_at` | timestamptz NOT NULL | `timestamps()`                             |

Contraintes et index (noms exacts) :

- CHECK `life_domains_name_ck` : `char_length(btrim(name)) between 1 and 40`
- CHECK `life_domains_emoji_ck` : `emoji is null or char_length(emoji) between 1 and 16`
- CHECK `life_domains_position_ck` : `position >= 0`
- INDEX `life_domains_user_id_idx` (user_id)
- UNIQUE INDEX `life_domains_user_id_id_uq` (user_id, id) : cible de la FK composite
- INDEX `life_domains_user_id_position_idx` (user_id, position)
- **Pas** d'unicité sur `name` ni sur `(user_id, position)`.

**Table `annual_goals`** (export `annualGoals`, types `AnnualGoal`, `NewAnnualGoal`)

| Colonne                    | Type                 | Contraintes           |
| -------------------------- | -------------------- | --------------------- |
| `id`                       | uuid PK              |                       |
| `user_id`                  | uuid NOT NULL        | FK `users.id` CASCADE |
| `year`                     | smallint NOT NULL    |                       |
| `domain_id`                | uuid NOT NULL        |                       |
| `title`                    | text NOT NULL        |                       |
| `description`              | text NULL            |                       |
| `progress`                 | smallint NOT NULL    | défaut 0              |
| `image_path`               | text NULL            |                       |
| `status`                   | text NOT NULL        | défaut `'active'`     |
| `created_at`, `updated_at` | timestamptz NOT NULL |                       |

- FK `annual_goals_domain_fk` : `(user_id, domain_id)` → `life_domains (user_id, id)` **ON DELETE RESTRICT**, ON UPDATE no action (drizzle `foreignKey({ name, columns: [userId, domainId], foreignColumns: [lifeDomains.userId, lifeDomains.id] }).onDelete('restrict')`)
- CHECK `annual_goals_year_ck` : `year between 2000 and 2100`
- CHECK `annual_goals_title_ck` : `char_length(btrim(title)) between 1 and 120`
- CHECK `annual_goals_description_ck` : `description is null or char_length(description) <= 2000`
- CHECK `annual_goals_progress_ck` : `progress between 0 and 100`
- CHECK `annual_goals_status_ck` : `status in ('active', 'archived')`
- CHECK `annual_goals_image_path_ck` : `image_path is null or (char_length(image_path) <= 255 and image_path ~ '^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*(/[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*)*$')` (grammaire de l'ADR 0011 §7 ; rejette `..`, `/` initial, `\`, `:`, `%`, espaces, octets nuls, non-ASCII)
- INDEX `annual_goals_user_id_idx` (user_id)
- INDEX `annual_goals_user_id_year_status_idx` (user_id, year, status)
- INDEX `annual_goals_user_id_domain_id_idx` (user_id, domain_id) : appui de la FK composite

`src/testing.ts` : `cleanData` ajoute, **avant** `DELETE FROM user_settings`... ordre final : `session`, `account`, `verification`, `annual_goals`, `life_domains`, `user_settings`, `users`.

### 3.4 Migration triggers (étape 4)

`pnpm --filter @numee/db exec drizzle-kit generate --custom --name=year_updated_at_triggers` → `drizzle/0005_year_updated_at_triggers.sql`, modèle 0003, séparateurs `--> statement-breakpoint` :

```sql
CREATE TRIGGER life_domains_set_updated_at BEFORE UPDATE ON "life_domains" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER annual_goals_set_updated_at BEFORE UPDATE ON "annual_goals" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

Le journal et le snapshot suivent la pratique de 0003. Le test `structure.int` échoue entre les étapes 3 et 4 (attendu, c'est le garde-fou) : les deux étapes forment une unité, ne pousser/merger qu'après la 4.

### 3.5 Seed (étape 6)

`src/seed.ts` : dans la transaction existante, après `user_settings` : `select count(*) from life_domains where user_id = demo.id` ; si 0, insérer `DEFAULT_LIFE_DOMAINS.map((d, i) => ({ userId, name, emoji, position: i }))`. Mettre à jour le commentaire d'en-tête (domaines faits, reste « mois exemple »). Relancer le seed : toujours 6 domaines.

### 3.6 Chemins sûrs (étape 7) : `apps/api/src/uploads/paths.ts` (+ `paths.test.ts`)

```ts
export const UPLOAD_PATH_MAX_LENGTH = 255;
export const UPLOAD_PATH_PATTERN: RegExp; // même grammaire que annual_goals_image_path_ck
export class UnsafeUploadPathError extends Error {
  name = 'UnsafeUploadPathError';
} // message MESSAGES.invalidImagePath
export function isSafeUploadRelativePath(relative: unknown): relative is string;
/** Valide, résout sous `root` (absolu, sinon TypeError) ; lève UnsafeUploadPathError. */
export function resolveUploadPath(root: string, relative: string): string;
```

Cas refusés (tous testés) : `''`, non-chaîne, `/etc/passwd`, `C:\x`, `C:/x`, `\\srv\x`, `a\b`, `..`, `../x`, `a/../b`, `a/..`, `a/./b`, `./a`, `a//b`, `a/`, `.hidden`, `a/.b`, `%2e%2e/x`, `..%2fx`, `a%00b`, `a\0b`, `a b`, nom Unicode, `…` (U+2025, U+FF0E), 256 caractères ; acceptés : `u1/g1-abc.png`, `a/b.c.d`, 255 caractères. Le résultat de `resolveUploadPath` commence par `root + path.sep` ; un lien symbolique n'est pas résolu (limite notée : xt2.3 devra écrire/lire sans suivre de liens créés par l'utilisatrice, qui ne peut pas en créer).
Constante `MESSAGES.invalidImagePath = "Chemin d'image invalide."` ajoutée à `apps/api/src/messages.ts`.

### 3.7 `UPLOADS_DIR` (étape 8)

`apps/api/src/env.ts` : ajouter `UPLOADS_DIR: string` (absolu) à `ApiEnv`. `parseEnv(source, options?: { baseDir?: string })` ; `baseDir` par défaut = racine du dépôt (fonction `findRepoRoot(startDir = dirname(import.meta.url))` qui remonte jusqu'à `pnpm-workspace.yaml`, repli `process.cwd()`). Règles : valeur absente ou vide → `./uploads` ; relative → `path.resolve(baseDir, value)` ; contient un octet nul → erreur ; `NODE_ENV=production` et valeur non absolue → erreur. Messages (`messages.ts`) : `invalidUploadsDir: 'UPLOADS_DIR doit être un chemin de dossier valide (absolu en production).'`, `uploadsDirNotWritable: "Le dossier d'uploads n'est pas accessible en écriture."`.
`apps/api/src/uploads/ensure-dir.ts` : `export async function ensureUploadsDir(dir: string): Promise<void>` (`mkdir -p`, puis `access(W_OK)`, erreur `uploadsDirNotWritable`). Appelé dans `server.ts` avant `listen` (pas dans `buildApp`). Tests : `env.test.ts` (défaut absolu, relatif résolu depuis `baseDir`, absolu conservé, production relatif refusé, octet nul), `ensure-dir.test.ts` (création dans un dossier temporaire, dossier non inscriptible refusé). `docker-compose.yml`, Dockerfile et `.env.example` : inchangés (vérifier seulement ; `tools/repo-config.test.mjs` couvre déjà).

### 3.8 Repository `lifeDomains` (étape 9)

Fichiers : `apps/api/src/repositories/errors.ts`, `life-domains.ts`, enregistrement dans `index.ts` (`createRepositories` retourne `{ userSettings, lifeDomains, annualGoals }`). Aucune méthode ne prend `userId`.

Erreurs typées (`repositories/errors.ts`, classe de base `RepositoryError extends Error { readonly code: string }`, messages depuis `MESSAGES`) :

| Classe                    | `code`                  | Message                                                                                                    | Champs                                          |
| ------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `LifeDomainInUseError`    | `life_domain_in_use`    | « Ce domaine contient encore des objectifs (actifs ou archivés) : supprimez-les ou déplacez-les d'abord. » | `domainId`, `goalCount`                         |
| `InvalidReorderError`     | `invalid_reorder`       | « Liste de domaines invalide pour le réordonnancement. »                                                   | `reason: 'duplicate' \| 'missing' \| 'unknown'` |
| `GoalDomainNotFoundError` | `goal_domain_not_found` | « Domaine introuvable. »                                                                                   | `domainId`                                      |
| `InvalidImagePathError`   | `invalid_image_path`    | « Chemin d'image invalide. »                                                                               |                                                 |

Signature :

```ts
export function createLifeDomainsRepository(
  db: Database,
  userId: string,
): {
  list(): Promise<LifeDomain[]>; // ORDER BY position, created_at, id
  get(id: string): Promise<LifeDomain | null>; // null si autre utilisatrice
  create(input: CreateLifeDomainInput): Promise<LifeDomain>; // position = max+1 (0 si aucun), transaction
  update(id: string, patch: UpdateLifeDomainInput): Promise<LifeDomain | null>; // liste blanche: name, emoji ; patch vide → get(id)
  reorder(ids: string[]): Promise<LifeDomain[]>; // transaction + FOR UPDATE ; renvoie list() ; lève InvalidReorderError
  delete(id: string): Promise<boolean>; // false si introuvable ; lève LifeDomainInUseError ; retasse les positions 0..n-1
  createDefaults(): Promise<LifeDomain[]>; // si list() est vide : insère DEFAULT_LIFE_DOMAINS ; sinon no-op ; renvoie list()
};
export type LifeDomainsRepository = ReturnType<typeof createLifeDomainsRepository>;
```

Détails : `reorder` refuse (avant toute écriture, rien n'est modifié) un doublon (`duplicate`), un id manquant de la liste (`missing`) et un id inconnu ou appartenant à une autre utilisatrice (`unknown`) ; liste vide acceptée seulement si l'utilisatrice n'a aucun domaine. `delete` : vérifie `count(*)` des objectifs de l'utilisatrice sur ce domaine (`goalCount`), lève avant le DELETE ; un code Postgres `23503` résiduel est aussi traduit en `LifeDomainInUseError`. Les violations CHECK (`23514`, ex. nom `'   '`) **ne sont pas** enveloppées : l'erreur Postgres remonte telle quelle (la validation propre relève de Zod, routes xt2.2).

### 3.9 Repository `annualGoals` (étape 10)

```ts
export function createAnnualGoalsRepository(
  db: Database,
  userId: string,
): {
  listByYear(year: number, options?: { includeArchived?: boolean }): Promise<AnnualGoal[]>;
  // défaut includeArchived=false ; ORDER BY life_domains.position, annual_goals.created_at, annual_goals.id (jointure sur (user_id, domain_id))
  get(id: string): Promise<AnnualGoal | null>;
  create(input: CreateAnnualGoalInput): Promise<AnnualGoal>;
  // vérifie le domaine (get filtré) sinon GoalDomainNotFoundError ; progress 0, status 'active', description/imagePath null par défaut
  update(id: string, patch: UpdateAnnualGoalInput): Promise<AnnualGoal | null>;
  // liste blanche: year, domainId, title, description, progress ; domainId vérifié (GoalDomainNotFoundError) ; id/userId/status/imagePath/dates ignorés
  archive(id: string): Promise<AnnualGoal | null>; // status='archived' ; idempotent
  unarchive(id: string): Promise<AnnualGoal | null>; // status='active'
  setImage(id: string, relativePath: string): Promise<AnnualGoal | null>; // isSafeUploadRelativePath sinon InvalidImagePathError ; aucun effet disque
  clearImage(id: string): Promise<AnnualGoal | null>; // image_path = NULL
  delete(id: string): Promise<boolean>;
};
export type AnnualGoalsRepository = ReturnType<typeof createAnnualGoalsRepository>;
```

`isSafeUploadRelativePath` est importé de `../uploads/paths.js`. Le repository ne supprime jamais de fichier. Les `year` / `progress` hors bornes remontent en violation CHECK Postgres `23514` (non enveloppée).

## 4. Contrats pour les tests (testeur)

- **Tests unitaires (sans base)** : §3.1, §3.2 (messages exacts), §3.6, §3.7.
- **`packages/db/test/year.int.test.ts` (nouveau, SQL direct via `pool`)** : défauts (`progress` 0, `status` `active`, `description`/`image_path`/`emoji` NULL) ; CHECK refusés en SQL (code `23514`) : nom vide / espaces / 41 caractères, emoji vide / 17 caractères, position -1, year 1999/2101, titre vide / 121, description 2001, progress -1/101, status `done`, image_path : `/abs`, `../x`, `a/../b`, `a\b`, `C:x`, `a%2e`, 256 caractères ; acceptés : progress 0 et 100, year 2000 et 2100, nom 40 caractères, image `u/g-1.png` ; (12,5 → arrondi par Postgres sur smallint, vérifier par le Zod, pas le SQL) ; deux domaines de même nom acceptés ; deux domaines de même position acceptés (pas d'unicité) ; FK composite : insérer un objectif avec `user_id` A et `domain_id` de B → `23503` ; RESTRICT : DELETE d'un domaine avec objectif → `23503`, domaine et objectif intacts ; DELETE d'un domaine sans objectif OK ; **DELETE de l'utilisateur A avec domaines et objectifs** → tout disparaît, ceux de B intacts (ne doit pas être bloqué par RESTRICT) ; UUID v7 des deux tables ; `updated_at` avance après UPDATE (trigger) ; existence des index nommés §3.3 (via `pg_indexes`) ; parité : `GOAL_STATUSES`, `PROGRESS_*`, `YEAR_*`, `DEFAULT_LIFE_DOMAINS` contre `pg_get_constraintdef` des CHECK.
- **Étendre** : `structure.int.test.ts` (ajouter `life_domains`, `annual_goals` au `arrayContaining` ; le garde-fou générique les couvre déjà), `migrate.int.test.ts` (`arrayContaining` des deux tables, deux appels de migration toujours idempotents, journal à 6 entrées), `ids-timestamps.int.test.ts` et `src/schema/columns.test.ts` (liste de tables), `isolation.int.test.ts` (deux utilisatrices : lecture, UPDATE, DELETE filtrés par `user_id` sur les deux tables), `seed.int.test.ts` (6 domaines après un seed et après deux seeds, ordre et emojis = `DEFAULT_LIFE_DOMAINS`, positions 0..5, aucun objectif).
- **`apps/api/test/repository.int.test.ts`** (ou `year-repository.int.test.ts`), pour A et B, **chaque opération** : `lifeDomains.list/get/create/update/reorder/delete/createDefaults`, `annualGoals.listByYear/get/create/update/archive/unarchive/setImage/clearImage/delete`.
  - A ne voit pas B ; `get`/`update`/`delete`/`archive`/`setImage`/… sur l'id de B → `null` / `false`, données de B inchangées ; `userId`/`id`/`position` passés dans un patch sont ignorés.
  - `annualGoals.create` et `update({ domainId })` avec un domaine de B → rejet `GoalDomainNotFoundError`, rien écrit.
  - `reorder` : permutation relue à l'identique ; positions denses 0..n-1 ; refus `duplicate` / `missing` / `unknown` (id de B inclus) sans écriture ; `create` après réordonnancement ajoute en fin.
  - `delete` d'un domaine : refusé (`LifeDomainInUseError`, `goalCount`) avec un objectif actif **et** avec un objectif archivé ; accepté sans objectif ; positions retassées.
  - `createDefaults` : 6 domaines identiques à `DEFAULT_LIFE_DOMAINS`, deuxième appel sans doublon, n'affecte pas B ; no-op si l'utilisatrice a déjà un domaine.
  - Objectifs : valeurs par défaut (progress 0, `active`, description et image null) ; `listByYear` exclut l'archivé par défaut, l'inclut avec `includeArchived: true` ; filtre par année ; tri par position du domaine ; archive/désarchive conservent domaine et année ; `setImage` accepte `u/g.png`, rejette `../x` et `/abs` (`InvalidImagePathError`) ; `clearImage` remet null ; suppression de l'objectif ne laisse aucune référence.
  - Suppression du compte A (via `DELETE FROM users`) : domaines et objectifs de A disparus, ceux de B intacts.
  - `createRepositories` expose `lifeDomains` et `annualGoals` ; erreur si `userId` vide (inchangé).

## 5. CA1 à CA8

| CA                                                                      | Étape(s)     | Vérification                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1 domaine, nom obligatoire, emoji facultatif                          | 2, 3, 9      | Zod (`createLifeDomainSchema`, messages) ; CHECK `life_domains_name_ck`/`emoji_ck` (`year.int`) ; `lifeDomains.create` sans emoji → `emoji` null ; nom `'   '` → `23514`                                                                                                                                                                                                                                                                  |
| CA2 ordre stable, réordonnancement sans doublon                         | 3, 9         | `list` trié ; `reorder` relu à l'identique, positions 0..n-1 ; refus des listes inexactes                                                                                                                                                                                                                                                                                                                                                 |
| CA3 objectif : défauts et champs obligatoires                           | 2, 3, 10     | Zod create (titre, année, domaine) ; défauts SQL et repository (progress 0, `active`, description/image null) ; CHECK titre                                                                                                                                                                                                                                                                                                               |
| CA4 progression entière 0..100                                          | 1, 2, 3      | `isValidProgress`, Zod (-1, 101, 12.5 refusés avec message), CHECK `annual_goals_progress_ck`, parité                                                                                                                                                                                                                                                                                                                                     |
| CA5 statut `active`/`archived`, archivage réversible                    | 1, 3, 10     | CHECK `annual_goals_status_ck` (`done` refusé) ; `archive`/`unarchive` conservent domaine et année ; `listByYear`                                                                                                                                                                                                                                                                                                                         |
| CA6 suppression d'un domaine refusée s'il a des objectifs               | 3, 9         | FK RESTRICT (`23503`) ; `LifeDomainInUseError` (actif et archivé), message exact, état inchangé ; suppression sans objectif OK                                                                                                                                                                                                                                                                                                            |
| CA7 isolation, pas de domaine d'une autre, cascade compte               | 3, 9, 10, 11 | FK composite (`23503`) ; `GoalDomainNotFoundError` ; tests A/B de chaque opération ; DELETE users cascade, B intact                                                                                                                                                                                                                                                                                                                       |
| CA8 image : chemin relatif sûr, persistance, pas de référence orpheline | 3, 7, 8, 10  | CHECK `annual_goals_image_path_ck` ; `isSafeUploadRelativePath`/`resolveUploadPath` (traversée, absolu, encodages, Windows, NUL) ; `setImage`/`clearImage`/`delete` ; `UPLOADS_DIR` : volume `uploads` déjà monté (`tools/repo-config.test.mjs`) ; persistance au redéploiement : `docker compose up -d` sans `-v` conserve le volume nommé (vérification manuelle documentée dans l'incrément, `deploy:local` ne touche pas aux volumes) |

## 6. Risques

1. **drizzle-kit et CHECK/regex/échappements** : le `\.` de la regex et `sql.raw` doivent donner un SQL correct dans `0004` et le snapshot ; relire le `.sql` généré, rejouer `drizzle-kit generate` (aucune dérive attendue) et exécuter la migration sur base vide. Repli : éditer `0004` à la main en gardant le snapshot cohérent.
2. **Trigger oublié** : `structure.int` échoue entre les étapes 3 et 4 (voulu) ; ne pas merger avant l'étape 4.
3. **RESTRICT et suppression de compte** : cascade `users` → `life_domains` et `annual_goals` ; vérifié manuellement sur Postgres 16 dans les deux ordres de création (OK), test d'intégration obligatoire (étape 5). Si un test échouait, passer la FK en `NO ACTION` (même refus, vérifié en fin d'instruction) et mettre l'ADR à jour.
4. **Concurrence** : `create`/`reorder` simultanés (positions en double) ; assumé, tri de départage, pas de verrou global.
5. **`Database` en transaction** : le type de `tx` de drizzle diffère de `Database` ; typer les helpers internes sur le type du callback de `db.transaction`.
6. **`findRepoRoot`** : dans l'image Docker `UPLOADS_DIR` est absolue, la recherche n'a lieu que si la valeur est relative ; repli `process.cwd()` testé.
7. **Fichiers orphelins** : suppression de compte, d'objectif ou remplacement d'image ne touche pas le disque (volontaire, xt2.3) ; à lister dans l'incrément.
8. **Sauvegarde** : `db:backup` / `db:restore` (numee-c9g.2) ne couvrent pas le volume `uploads` : une restauration de la base peut référencer des fichiers absents. **À signaler par l'orchestrateur sur numee-c9g.2 (note beads).**
9. **nginx** : `client_max_body_size` par défaut 1 Mo, à lever dans xt2.3 avec l'upload.
10. **Parité DB/domaine/shared** : trois copies des bornes ; tests de parité obligatoires (§4).

## 7. Hors périmètre rappelé

Routes `/life-domains` et `/goals`, 409 HTTP, upload multipart, service de fichiers, nginx, UI, création des domaines à l'inscription (hook `user-settings-hook.ts`, xt2.2), bilan annuel (xt2.5), purge des fichiers.
