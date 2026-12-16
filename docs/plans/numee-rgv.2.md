# Plan technique — numee-rgv.2 · Monorepo et outillage qualité

Branche `feature/numee-rgv.2-monorepo-tooling` · Spec : `docs/specs/numee-rgv.2.md` · ADR : 0001 (format de commit), 0002 (versions Node/pnpm).
Décisions de Prysca : scope libre mais obligatoire ; `Merge`/`fixup!`/`squash!` exemptés ; `wip` accepté partout. Aucun code applicatif, aucun `git push`.

## 1. Fichiers à créer ou modifier

Racine :

- `package.json` · `pnpm-workspace.yaml` · `.npmrc` · `.nvmrc` · `.editorconfig`
- `tsconfig.base.json`
- `eslint.config.mjs` · `.prettierrc.json` · `.prettierignore`
- `lint-staged.config.mjs` · `commitlint.config.mjs`
- `.husky/pre-commit` · `.husky/commit-msg`
- `tools/commitlint/gitmoji-plugin.mjs` · `tools/commitlint/gitmoji-plugin.test.mjs`
- `tools/verify-hooks.sh` (vérification des hooks réels dans un clone jetable, voir §5)
- `README.md` (français : prérequis, commandes, format de commit)
- `pnpm-lock.yaml` (généré)
- Modifier `.gitignore` : ajouter `node_modules/`, `dist/`, `coverage/`, `*.tsbuildinfo`, `.env`, `.env.*` (sauf `!.env.example`), sans retirer l'existant.

Coquilles d'espaces (3 fichiers chacune) pour `apps/web`, `apps/api`, `packages/domain`, `packages/shared`, `packages/db`, `e2e` :

- `<espace>/package.json` : `name` `@numee/web`, `@numee/api`, `@numee/domain`, `@numee/shared`, `@numee/db`, `@numee/e2e` ; `private`, `type: module`, `scripts.typecheck: "tsc --noEmit"`, devDependency `typescript`.
- `<espace>/tsconfig.json` : `extends` `tsconfig.base.json` (chemin relatif adapté), `include: ["src"]`.
- `<espace>/src/index.ts` : `export {};` (aucune logique).

Docs : `docs/adr/0001-format-commit-gitmoji-commitlint.md`, `docs/adr/0002-versions-node-pnpm.md` (rédigés), ce plan. Doc vivante et mise à jour d'architecture : étape 8 du process (documentaliste), pas ici.

## 2. Configuration

**package.json racine** : `private: true`, `type: module`, `packageManager: pnpm@12.23.0`, `engines {node: ">=22", pnpm: ">=12"}`.
Scripts :

- `prepare`: `husky`
- `typecheck`: `pnpm -r --if-present typecheck`
- `lint`: `eslint .` · `lint:fix`: `eslint . --fix`
- `format`: `prettier --check .` · `format:fix`: `prettier --write .`
- `test:commitlint`: `vitest run tools/commitlint` (le script `test` global reste libre pour les tâches de test)
- `check`: `pnpm typecheck && pnpm lint && pnpm format && pnpm test:commitlint`
- Ciblage d'un espace : `pnpm --filter @numee/domain typecheck`.

DevDependencies racine : `typescript`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `prettier`, `husky`, `lint-staged`, `@commitlint/cli`, `@commitlint/lint`, `@commitlint/load`, `vitest`. Versions : caret résolues à l'installation, figées par le lockfile.

**pnpm-workspace.yaml** : `packages: ["apps/*", "packages/*", "e2e"]`.

**.npmrc** : `engine-strict=true`. **.nvmrc** : `22`.

**tsconfig.base.json** : `strict: true`, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `forceConsistentCasingInFileNames`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck` ; `target ES2022`, `module ESNext`, `moduleResolution Bundler`, `lib ["ES2023"]` (le DOM est ajouté par `apps/web` plus tard), `noEmit: true`. Chaque espace l'étend.

**ESLint (flat)** : `@eslint/js` recommended + `typescript-eslint` `recommendedTypeChecked` avec `projectService: true` (`no-explicit-any` en erreur), `eslint-config-prettier` en dernier. Bloc non typé (`disableTypeChecked`) pour `**/*.{js,mjs,cjs}` et `tools/**`. `ignores` : `**/node_modules`, `**/dist`, `**/coverage`, `.beads`, `.claude`, `docs/**/*.html`, `pnpm-lock.yaml`.

**Prettier** : `.prettierrc.json` (`singleQuote`, `semi`, `trailingComma: all`, `printWidth: 100`, `endOfLine: lf`). `.prettierignore` : `pnpm-lock.yaml`, `.beads`, `docs/**/*.html`, `AGENTS.md`, `node_modules`, `dist`, `coverage`.

**Husky v9** : `.husky/pre-commit` → `pnpm exec lint-staged` ; `.husky/commit-msg` → `pnpm exec commitlint --edit "$1"`. Fichiers exécutables. `prepare: husky` active `core.hooksPath=.husky/_` à chaque `pnpm install` (CA10).

**lint-staged** (`lint-staged.config.mjs`) :

- `*.{ts,tsx,js,mjs,cjs}` → `eslint --fix`, `prettier --write`
- `*.{json,md,yml,yaml,css}` → `prettier --write`

Seuls les fichiers indexés sont traités (CA7) ; les modifications non indexées (`AGENTS.md`, `.beads/issues.jsonl`) ne sont jamais touchées. Ne pas utiliser `--no-stash`.

**commitlint** (`commitlint.config.mjs`) : `plugins: [gitmoji-plugin]`, aucun `extends`, `defaultIgnores: true` (couvre `Merge`, `fixup!`, `squash!`) + `ignores: [m => /^Merge /.test(m)]` en filet ; toutes les règles du plugin en `[2, "always"]`. Règles du plugin (un message d'erreur français par règle) :

1. `gitmoji-emoji` : l'en-tête commence par un emoji suivi d'un espace.
2. `gitmoji-type` : type dans la liste du skill (16 types).
3. `gitmoji-emoji-type` : l'emoji correspond au type.
4. `gitmoji-scope` : `(scope)` présent, `[a-z0-9-]+`.
5. `gitmoji-description` : non vide après `: `.
6. `gitmoji-no-period` : pas de point final.
7. `gitmoji-header-length` : 72 points de code maximum (U+FE0F ignoré).
8. `gitmoji-refs` : ligne `Refs: none` ou `Refs: numee-[a-z0-9]+(\.\d+)*`, séparée du corps par une ligne vide.
9. `gitmoji-coauthor-order` : toute ligne `Co-Authored-By:` vient après `Refs:`.

Normalisation : retrait de U+FE0F sur l'en-tête et sur la table (§4).

## 3. Ordre des commits (tous `Refs: numee-rgv.2`, attribution après `Refs:`)

Les hooks ne sont actifs qu'à partir du commit 6 (premier `pnpm install` après l'ajout de `.husky/`) ; le contrôle des messages l'est à partir du commit 8.

1. `📝 docs(docs): planifier le monorepo et ses contrôles de commit` (plan + ADR 0001, 0002)
2. `🔧 config(monorepo): déclarer les espaces de travail pnpm` (package.json, pnpm-workspace, .npmrc, .nvmrc, .gitignore)
3. `🔧 config(monorepo): imposer le typage strict commun` (tsconfig.base)
4. `🏗️ archi(monorepo): créer les coquilles des six espaces` (package.json, tsconfig, src/index.ts ×6 ; lockfile)
5. `🔧 config(qualite): ajouter ESLint, Prettier et EditorConfig`
6. `🔧 config(husky): contrôler les fichiers indexés avant commit` (Husky, lint-staged, `prepare`)
7. `✅ test(commitlint): écrire les cas de messages acceptés et refusés`
8. `🔧 config(commitlint): vérifier le format gitmoji des messages` (plugin, config, `.husky/commit-msg`)
9. `📝 docs(docs): documenter les commandes et le format de commit` (README, `tools/verify-hooks.sh`)

Le scope doit rester en ASCII minuscule (`qualite`, pas `qualité`). Ne jamais utiliser `git add -A` ni `git add .` : ajouter les chemins explicitement.

## 4. Emoji et U+FE0F

Table du plugin : emoji de référence sans U+FE0F. Pour chaque message, `normalize(s) = s.replaceAll("️", "")` (échappement, jamais le caractère littéral), appliqué à l'emoji extrait et à la table. Les quatre emoji concernés (♻, 🗃, 🏗, ⬆) sont testés dans leurs deux formes. L'emoji est extrait comme premier segment avant le premier espace (pas de regex Unicode fragile) ; texte ASCII → `gitmoji-emoji` échoue ; emoji inconnu ou ne correspondant pas au type → `gitmoji-emoji-type` échoue.

## 5. Stratégie de test de « commit mal formé refusé »

Niveau 1, automatisé (`pnpm test:commitlint`, sans aucun commit) : `load(config)` puis `lint(message, rules, opts)` sur des chaînes. Tableau de cas : 16 paires emoji/type valides (deux formes pour les quatre emoji à U+FE0F), CA8 (trois variantes dont `Co-Authored-By` après `Refs`), CA9 a à i (chacun doit échouer avec la règle attendue et un message français), exemptions (`Merge branch 'x'`, `fixup! …`, `squash! …`), limites (en-tête de 72 vs 73 caractères avec emoji, `Refs:` sans ligne vide, id `numee-rgv.2`).

Niveau 2, hooks réels (CA1, CA5 à CA7, CA9, CA10), script `tools/verify-hooks.sh` : `git clone --local` du dépôt dans un dossier temporaire (scratchpad), `pnpm install --frozen-lockfile` (déclenche `prepare`), puis dans ce clone : fichier indexé fautif → commit refusé et `git rev-parse HEAD` inchangé ; fichier mal formaté → commit accepté et fichier reformaté ; fichier fautif non indexé ignoré ; messages valides acceptés, invalides refusés. Le dépôt de travail n'est jamais touché ; le script ne fait ni push ni `--no-verify`.

## 6. Points de vigilance

- **Poule et œuf** : les tests du plugin (commit 7) ne passent qu'avec le plugin (commit 8). Les deux étapes sont développées ensemble, puis livrées test d'abord si le plugin n'est pas encore branché au hook ; vérifier que `pnpm check` est vert à chaque commit.
- **U+FE0F** : éditeurs et saisie de `git commit -m` peuvent ajouter ou retirer le sélecteur ; voir §4.
- **Longueur** : compter en points de code, pas en unités UTF-16 (`[...s].length`, après retrait de U+FE0F).
- **Hooks dans un worktree** : `core.hooksPath` est dans la config commune du dépôt et vaut `.husky/_` (chemin relatif, résolu depuis la racine de chaque worktree). Or `.husky/_` n'est pas versionné : un worktree neuf n'a pas ce dossier tant que `pnpm install` n'y a pas tourné, et git ignore alors silencieusement les hooks (risque CA10). Mitigations : `pnpm install` obligatoire dans chaque nouveau worktree (à ajouter à `/task-start`), mention dans le README, vérification pratique avec `git worktree add` dans `verify-hooks.sh`.
- **Fichiers à ne pas committer** : `.envrc` (config perso), `AGENTS.md` et `.beads/issues.jsonl` (modifiés par beads). Aucun `git add -A` ; `git status` avant chaque commit ; `AGENTS.md` et `.beads` sont dans `.prettierignore` et les ignores ESLint pour qu'un futur `pnpm format:fix` ne les réécrive pas.
- **Commit 1 sans hook** : fait avant l'installation, donc sans contrôle automatique ; son message est écrit conforme et `verify-hooks.sh` rejoue `commitlint` sur l'historique de la branche (hors commit `🎉 init` existant, non réécrit).
- **pnpm 12.23.0** : version plus récente que la ligne connue lors du brief ; syntaxe de `pnpm-workspace.yaml` et sorties de `pnpm -r list` à valider à l'installation, plan corrigé avant d'avancer en cas d'écart (ADR 0002).
- **Scripts de build** : pnpm bloque les scripts post-install par défaut ; `esbuild` (via Vitest) peut exiger `onlyBuiltDependencies` dans `pnpm-workspace.yaml`.
- **ESLint typé** : `projectService` doit trouver un `tsconfig` pour chaque fichier TS ; les fichiers de configuration JS sont dans le bloc non typé.
- **lint-staged et Prettier** : le Markdown de la doc est reformaté au commit (accepté, sauf `AGENTS.md`).
- Aucun `--no-verify`, aucun `git push`, aucun `bd dolt push`.

## 7. Critères d'acceptation et vérification

| CA   | Vérification                                                                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1  | Clone neuf, `pnpm install` à la racine, `pnpm -r list --depth -1` affiche les six espaces (automatisé dans `verify-hooks.sh`).                                         |
| CA2  | `pnpm typecheck` OK ; dans le clone jetable, un `any` implicite dans un espace fait échouer la commande en nommant le fichier.                                         |
| CA3  | `pnpm lint` OK ; dans le clone jetable, une violation fait échouer avec la règle et la ligne.                                                                          |
| CA4  | Fichier mal formaté : `pnpm format` échoue ; `pnpm format:fix` puis `pnpm format` réussit.                                                                             |
| CA5  | Clone jetable : fichier indexé fautif, `git commit` refusé, HEAD inchangé, détail ESLint affiché.                                                                      |
| CA6  | Clone jetable : fichier mal formaté indexé, commit accepté, contenu reformaté dans le commit.                                                                          |
| CA7  | Clone jetable : un fichier fautif non indexé et un fichier sain indexé, le commit passe.                                                                               |
| CA8  | Vitest (trois variantes) et un vrai commit conforme dans le clone jetable.                                                                                             |
| CA9  | Vitest cas a à i (règle attendue, message en français) et refus réel de deux messages dans le clone jetable.                                                           |
| CA10 | Clone neuf, `pnpm install` seul : `git config core.hooksPath` vaut `.husky/_` et un commit invalide est refusé ; idem dans un `git worktree add` après `pnpm install`. |
| CA11 | Relecture du README : commandes `typecheck`, `lint`, `format`, `format:fix`, `check`, `test:commitlint`, format de commit, prérequis worktree, tout en français.       |

## 8. Points à confirmer par Prysca

1. Versions : `pnpm@12.23.0` (`packageManager`) et Node `>=22` avec `.nvmrc` à `22`.
2. Ajouter `.envrc` au `.gitignore` (recommandé, fichier personnel).
3. Scope : ASCII minuscule `[a-z0-9-]+` (donc `qualite`, pas `qualité`).
4. Options TypeScript au-delà de `strict` (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) dès le départ.
5. Ajouter `pnpm install` dans `/task-start` pour chaque nouveau worktree (sinon hooks inactifs).
