# Numee

« Personal OS » desktop pour planifier son année, ses mois, ses semaines et ses journées (cycle Bilan → Plan). Source de vérité produit : [`docs/PRD.md`](docs/PRD.md).

## Prérequis

- Node.js 22 ou plus (`.nvmrc` : `nvm use`)
- pnpm 12 ou plus (version fixée par `packageManager` : `pnpm@12.23.0`)

## Installation

```bash
pnpm install
```

`pnpm install` exécute `prepare`, qui active les hooks Git (Husky, `core.hooksPath` = `.husky/_`).

**Nouveau worktree** : lancer `pnpm install` dans chaque `git worktree` créé, sinon les hooks ne s'exécutent pas.

## Commandes

| Commande                                | Rôle                                                     |
| --------------------------------------- | -------------------------------------------------------- |
| `pnpm typecheck`                        | Vérifie les types de tous les espaces de travail         |
| `pnpm lint`                             | ESLint sur tout le dépôt (`pnpm lint:fix` pour corriger) |
| `pnpm format`                           | Vérifie le formatage Prettier                            |
| `pnpm format:fix`                       | Reformate les fichiers avec Prettier                     |
| `pnpm test:commitlint`                  | Teste les règles de format des messages de commit        |
| `pnpm check`                            | Enchaîne typecheck, lint, format et test:commitlint      |
| `pnpm --filter @numee/domain typecheck` | Cible un seul espace de travail                          |
| `bash tools/verify-hooks.sh`            | Vérifie les hooks réels dans un clone jetable            |

## Espaces de travail

`apps/web`, `apps/api`, `packages/domain`, `packages/shared`, `packages/db`, `e2e` (paquets `@numee/*`).

## Contrôles de commit

- **Avant commit** (`pre-commit`) : lint-staged corrige (ESLint, Prettier) uniquement les fichiers indexés ; une erreur ESLint restante bloque le commit.
- **Message** (`commit-msg`) : commitlint vérifie le format gitmoji.

Format :

```
<emoji> <type>(<scope>): <description à l'impératif, en français>

<corps optionnel>

Refs: <id beads | none>
Co-Authored-By: ...   (optionnel, toujours après Refs)
```

Règles : emoji correspondant au type, scope obligatoire en minuscules ASCII (`[a-z0-9-]+`), pas de point final, en-tête de 72 caractères maximum, ligne vide avant `Refs:`. Les messages `Merge …`, `fixup!` et `squash!` sont exemptés.

Types : `init` 🎉, `feat` ✨, `fix` 🐛, `refactor` ♻️, `ui` 💄, `test` ✅, `docs` 📝, `db` 🗃️, `config` 🔧, `docker` 🐳, `deploy` 🚀, `security` 🔒, `archi` 🏗️, `deps` ⬆️, `remove` 🔥, `wip` 🚧.

Détails : [ADR 0001](docs/adr/0001-format-commit-gitmoji-commitlint.md), [ADR 0002](docs/adr/0002-versions-node-pnpm.md). N'utilisez jamais `--no-verify`.
