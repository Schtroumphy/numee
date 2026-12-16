# ADR 0011 — Schéma de l'année : domaines de vie, objectifs annuels, chemins d'images

- **Statut** : accepté
- **Date** : 2026-12-16
- **Tâche** : numee-xt2.1

## Contexte

L'epic Année (xt2.2 à xt2.6) a besoin de deux tables métier, `life_domains` et `annual_goals` (PRD §8.4), et d'un emplacement de stockage pour les images d'objectifs (PRD §13, décision 6 : fichiers sur disque, chemin en base). Le PRD ne définit ni les statuts d'un objectif, ni la plage de progression, ni le comportement à la suppression d'un domaine, ni la forme du chemin d'image. Le volume `uploads` et la variable `UPLOADS_DIR` existent déjà (numee-rgv.3) mais aucun code ne les lit. Les conventions de l'ADR 0004 (UUID v7, `timestamps()`, `user_id` indexé, trigger `updated_at`) et de l'ADR 0005 (repositories filtrés par `user_id`) s'appliquent. Les 13 questions du brief (`docs/specs/numee-xt2.1-brief.md` §7) sont tranchées ci-dessous.

## Décision

1. **Statut** : `text` + CHECK `annual_goals_status_ck` (`active`, `archived`), pas d'enum Postgres (retrait impossible, `ADD VALUE` non transactionnel). Pas de `done` : 100 % de progression l'exprime. Archiver n'est pas supprimer. Constantes `GOAL_STATUSES` dans `packages/domain`, test de parité avec le CHECK.
2. **Progression** : `smallint NOT NULL DEFAULT 0`, CHECK 0..100 (`annual_goals_progress_ck`). **Année** : `smallint NOT NULL`, CHECK 2000..2100.
3. **Suppression d'un domaine** : FK `ON DELETE RESTRICT`, colonne `domain_id` non nulle. Le repository refuse avec une erreur typée `LifeDomainInUseError` (409 côté API en xt2.2) ; la FK est le filet de sécurité. Un domaine sans objectif (actif ou archivé) peut être supprimé. La suppression d'un compte supprime domaines et objectifs (`user_id` en cascade) : vérifié par test, la RESTRICT ne bloque pas cette cascade.
4. **Étanchéité inter-utilisateurs en base** : unique `(user_id, id)` sur `life_domains` et FK composite `annual_goals (user_id, domain_id) → life_domains (user_id, id)`. Un objectif ne peut pas pointer vers le domaine d'une autre utilisatrice, même en contournant le repository. Le repository vérifie aussi (`GoalDomainNotFoundError`) pour donner une erreur claire plutôt qu'une violation de FK.
5. **Position** : entier dense (`integer NOT NULL`, CHECK `>= 0`), sans unicité sur `(user_id, position)` (elle bloquerait les permutations). Création en fin (`max + 1`, `0` pour le premier). `reorder(ids[])` : transaction, verrou des lignes de l'utilisatrice, refus de toute liste qui n'est pas **exactement** l'ensemble de ses domaines (`InvalidReorderError`), puis positions `0..n-1`. La suppression retasse les positions. Tri de lecture : `position, created_at, id`. Limite : deux réordonnancements concurrents, dernier écrit gagne.
6. **Noms et textes** : nom de domaine **non unique** (décision visible de la spec), obligatoire non vide après `btrim`, 1..40 caractères ; emoji facultatif (NULL), 1..16 caractères ; titre d'objectif 1..120 ; description NULL ou ≤ 2000. Zod (trim + messages français) aux frontières, CHECK en défense en profondeur.
7. **Chemin d'image** : `text` nullable, **relatif à `UPLOADS_DIR`**, jamais absolu. Grammaire unique, répétée à l'identique en SQL (`annual_goals_image_path_ck`) et en TypeScript (`isSafeUploadRelativePath`) : segments séparés par `/`, chaque segment `[A-Za-z0-9_-]+` éventuellement suivi de groupes `.[A-Za-z0-9_-]+`, longueur ≤ 255. Cela exclut par construction `..`, segment vide ou commençant par `.`, `/` initial ou final, `\`, `:`, `%` (encodages), espaces, octets nuls et caractères non ASCII. `resolveUploadPath(root, relative)` (apps/api, module de chemins sûrs) valide la grammaire, résout sous une racine absolue et vérifie que le résultat reste sous la racine. Le chemin n'est jamais construit depuis une entrée client (nom généré par xt2.3, sous-dossier `<userId>/` recommandé pour la purge). `setImage` / `clearImage` n'ont aucun effet de bord sur le disque.
8. **Lecture de `UPLOADS_DIR`** : `apps/api/src/env.ts`, défaut `./uploads`, valeur relative résolue depuis la **racine du dépôt** (pas le `cwd`), valeur absolue exigée en production. Le dossier est créé (`mkdir -p`) et son accès en écriture vérifié au démarrage du serveur (échec explicite), pas à la construction de l'application (tests).
9. **Constantes dans `packages/domain`** : `GOAL_STATUSES`, bornes de progression et d'année, `DEFAULT_LIFE_DOMAINS` (Santé 🌿, Voyages ✈️, Carrière 🚀, Finances 💰, Maison 🏡, Relations 💛 ; PRD §3), sur le modèle de `DEFAULT_USER_SETTINGS`, avec tests de parité (seed, `createDefaults`, CHECK). Les bornes sont répétées dans `packages/shared` (le domaine n'est qu'une devDependency de shared, ADR 0010 §10) et vérifiées égales par test.
10. **Migrations** : `0004` générée (tables, index, CHECK, FK), `0005` écrite à la main `--custom` (triggers `set_updated_at`, modèle 0001/0003). `cleanData` supprime `annual_goals`, puis `life_domains`, avant `users`.
11. **Domaines par défaut** : le seed les crée pour le compte de démo si elle n'a aucun domaine (idempotent). `lifeDomains.createDefaults()` fait de même pour l'inscription (branchée en xt2.2).

## Alternatives écartées

- **Cascade à la suppression d'un domaine** : destruction silencieuse du vision board et fichiers orphelins. **SET NULL** : contredit « un objectif est rattaché à un domaine » (PRD §3).
- **Unicité `lower(name)` des domaines** : écartée (décision visible : deux domaines proches sont légitimes).
- **Position fractionnaire / unicité différée** : complexité inutile pour une dizaine de lignes.
- **Enum Postgres pour le statut** : migrations non transactionnelles et irréversibles.
- **Chemin absolu ou URL en base** : non portable (hôte vs conteneur, restauration).
- **Statut `done`** : spéculatif, aucune règle métier associée.

## Conséquences

- xt2.2 et xt2.3 ajoutent routes et upload sans toucher au schéma ; xt2.6 pourra changer `year` ou copier un objectif sans colonne supplémentaire.
- Le 409 de suppression de domaine est une erreur typée du repository, traduite par les routes.
- Une table d'une centaine de lignes porte 4 index : surindexation assumée pour tenir la convention `user_id` et le coût de la FK composite.
- **Limites** : les fichiers d'un compte supprimé restent sur disque (purge : xt2.3) ; `db:backup` / `db:restore` ne couvrent pas le volume `uploads` (à traiter en numee-c9g.2) ; le plafond nginx de 1 Mo (`client_max_body_size`) devra être levé en xt2.3 ; `reorder` concurrent non protégé ; la création concurrente de deux domaines peut produire une position en double (tri de départage, corrigé au prochain `reorder`).
