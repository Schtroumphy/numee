# Brief de contexte — numee-rgv.2 : Monorepo pnpm et outillage qualité

Branche : `feature/numee-rgv.2-monorepo-tooling` (depuis `develop`) · Epic : numee-rgv (Socle P0)
Critère d'acceptation : **un commit mal formé est refusé**.

## 1. Fichiers existants

Aucun existant côté code : ni `package.json`, ni `pnpm-workspace.yaml`, ni `tsconfig`, ni config ESLint/Prettier/Husky/commitlint, ni `apps/` ni `packages/` ni `e2e/`.

Présents et à respecter :

- `.gitignore` : ne contient que les entrées beads. À compléter (`node_modules`, `dist`, `.env`, `coverage`, `*.tsbuildinfo`...), sans retirer l'existant.
- `docs/adr/0000-template.md` : format ADR à suivre.
- `docs/specs/` vide ; `docs/increments/_template` et `index.html`, `docs/architecture/index.html` existent.
- `.claude/skills/gitmoji/SKILL.md` : source du format de commit à faire vérifier par commitlint.
- `.beads/`, `CLAUDE.md`, `AGENTS.md`, `.envrc` : hors périmètre. `.beads/issues.jsonl`, `AGENTS.md`, `.envrc` sont modifiés/non suivis dans le working tree : ne pas les embarquer dans les commits de cette tâche (`.envrc` contient une config perso, ne pas le committer).

Environnement constaté : Node v22.22.3, pnpm 12.23.0 (à vérifier : version inhabituelle, voir §5).

## 2. Flux cible

1. `git commit` déclenche Husky `pre-commit` : `lint-staged` (Prettier + ESLint sur les fichiers indexés).
2. Husky `commit-msg` : `commitlint --edit` vérifie le message.
3. Si l'un échoue, le commit est refusé (jamais de `--no-verify`).

Livrables attendus (PRD §8.1-8.2, descriptif beads) :

- `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `e2e`), `package.json` racine (private, `packageManager`, `engines`, scripts `lint`, `format`, `typecheck`, `prepare`).
- `tsconfig.base.json` en `strict`, étendu par chaque paquet.
- Squelettes minimaux de `apps/web`, `apps/api`, `packages/domain|shared|db`, `e2e` (un `package.json` chacun, sans logique : le contenu appartient à numee-rgv.5, .7, .8, etc.).
- ESLint (flat config, typescript-eslint), Prettier, `.editorconfig`.
- `.husky/pre-commit`, `.husky/commit-msg`, config `lint-staged`, `commitlint.config` avec règles personnalisées.
- Branche `develop` : existe déjà localement (vérifié) ; confirmer qu'aucun remote n'est requis.

## 3. ADR liés ou à prévoir

Aucun ADR existant. À prévoir (courts) :

- **ADR 0001 — Format de commit gitmoji dans commitlint** : parser personnalisé (`headerPattern`) car le preset conventional ne gère pas l'emoji en préfixe ; liste fermée emoji/type du skill ; trailer `Refs:` obligatoire (`Refs: none` autorisé hors tâche) ; en-tête 72 car. max ; `Co-Authored-By` toléré après `Refs:`.
- **ADR 0002 (optionnel, à trancher en plan)** : versions Node/pnpm figées et gestion (`engines`, `packageManager`/corepack, `.nvmrc`). Pas de déviation de stack, donc un seul ADR est acceptable si regroupé.

Aucune déviation de la stack PRD §8.1 prévue. Choix de ESLint flat config et de lint-staged/Prettier = dans la stack, pas d'ADR requis.

## 4. Impact documentation vivante

- Nouvel incrément `docs/increments/numee-rgv.2-monorepo-tooling/index.html` (skill `living-doc`) : slides besoin, arborescence, flux hook (diagramme de séquence commit → pre-commit → commit-msg), points critiques, tests (cas de messages refusés/acceptés), ADR.
- `docs/increments/index.html` : ajouter l'entrée.
- `docs/architecture/index.html` : ajouter l'arborescence monorepo et la chaîne qualité.
- `CLAUDE.md` liste les commandes « disponibles une fois le Socle livré » : `pnpm test`, `dev`, etc. ne seront pas toutes présentes après cette tâche (seules lint/format/typecheck). Pas de modification requise, à signaler au documentaliste.

## 5. Points d'attention

**Format de commit**

- Regex type : `^(🎉|✨|🐛|♻️|💄|✅|📝|🗃️|🔧|🐳|🚀|🔒|🏗️|⬆️|🔥|🚧) (init|feat|fix|refactor|ui|test|docs|db|config|docker|deploy|security|archi|deps|remove|wip)\(([a-z0-9-]+)\): .+[^.]$`.
- Pièges emoji : certains portent un sélecteur de variation U+FE0F (♻️, 🗃️, 🏗️, ⬆️) ; le pattern doit accepter les deux formes (avec/sans FE0F) et vérifier la cohérence emoji/type. Tester explicitement chaque paire.
- Le scope est obligatoire dans le skill ; liste indicative (`web`, `api`, `domain`, `db`, `shared`, `mois`, `semaine`, `annee`, `aujourdhui`, `suivi`, `docs`...) : accepter tout kebab-case plutôt qu'une liste fermée, vu les scopes futurs (`e2e`, `docker`, `config`...).
- Trailer : `Refs: <id>` obligatoire, id de la forme `numee-xxxx` avec sous-tâches `numee-rgv.2` (le point doit passer) ou `none`. Il doit précéder `Co-Authored-By`. commitlint s'appuie sur le parsing footer : vérifier que `Refs:` est bien reconnu comme footer (ligne vide avant) ; règle custom via plugin local si besoin.
- Description : impératif, français, sans point final, 72 car. max sur la première ligne (compter les emoji correctement).
- Ignorer les messages de merge `--no-ff` (`Merge branch ...`) et ceux de bd/rebase : `ignores` à définir, sinon le merge dans `develop` échoue.
- Commits de cette tâche : un commit par changement logique, tous avec `Refs: numee-rgv.2` et le trailer d'attribution après.

**Versions Node/pnpm**

- Node local 22.22.3 (LTS) : fixer `engines.node` (`>=22`) et `.nvmrc`.
- pnpm local affiché 12.23.0 : valeur à confirmer (pnpm 10.x était la ligne stable connue ; vérifier `pnpm -v` hors du dossier et via corepack). Fixer `packageManager` sur la version réellement installée, et `engines.pnpm`. Si la version est inhabituelle, la dire explicitement dans le plan.
- pnpm récent bloque les scripts de build des dépendances par défaut : lister `onlyBuiltDependencies` (ex. `esbuild`) quand les paquets arriveront.
- `strict-peer-dependencies`/`.npmrc` : à décider en plan.

**Hooks Husky**

- `prepare: husky` : le hook s'installe au `pnpm install`. Le premier commit d'outillage doit être fait avant l'activation, puis les suivants testés.
- Husky v9 : fichiers `.husky/*` sans shebang obligatoire, mais exécutables ; appeler via `pnpm exec`.
- Ne pas contourner : vérification du critère par un test scripté (message mal formé refusé, message correct accepté), idéalement un test Vitest sur la config commitlint (lint de chaînes), sans créer de faux commits.
- Les worktrees git (`git worktree add`) partagent `.git/hooks` via `core.hooksPath` : Husky positionne `core.hooksPath=.husky/_`, vérifier que cela fonctionne dans un worktree.
- lint-staged ne doit traiter que les fichiers indexés ; exclure `.beads/`, `docs/**/*.html` du lint si bruyant.
- ESLint/TS strict sur des paquets presque vides : prévoir des `src/index.ts` minimaux pour que `typecheck` et `lint` passent.

**Risques**

- Bloquer les autres tâches du Socle (.3, .5, .7, .8 dépendent de celle-ci) : livrer vite et stable.
- Conflit potentiel avec `.beads/issues.jsonl` modifié par bd : les hooks lint-staged ne doivent pas le réécrire.
- Aucun `git push` ni `bd dolt push` sans accord de Prysca.
