# Numee

« Personal OS » desktop pour planifier son année, ses mois, ses semaines et ses journées (cycle **Bilan → Plan**).
**Source de vérité : [`docs/PRD.md`](docs/PRD.md)** — lis-le avant toute tâche. Maquettes : https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U (la maquette prime sur le texte pour la mise en page).
Propriétaire produit : Prysca. Interface et commits **en français**.

## Stack (PRD §8, toute déviation → ADR dans `docs/adr/`)

pnpm workspaces · React + TS + Vite, React Router, TanStack Query, Tailwind (tokens de thème) · Fastify + TS · Zod partagé · PostgreSQL 16 (Docker) · Drizzle + drizzle-kit · Better Auth · Vitest / Testing Library / Playwright · ESLint, Prettier, Husky, lint-staged, commitlint.
Arborescence : `apps/web`, `apps/api`, `packages/{domain,shared,db}`, `e2e/`, `docker/`, `docs/`.

## Commandes (disponibles une fois le Socle livré)

`pnpm dev` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm test` · `pnpm test:int` · `pnpm e2e:install` (une fois) · `pnpm test:e2e` · `pnpm ci:local` (check + test + test:int + test:e2e, `--sans-docker` / `--sans-e2e`) · `pnpm deploy:local` · `pnpm db:backup` / `db:restore` · `pnpm docs:serve`

## Process de développement (PRD §10.5)

Une tâche beads = une branche `feature/<id>-<slug>`. Commandes slash, dans l'ordre :

| Commande | Étape |
|---|---|
| `/autopilot [%]` | Enchaîne les tâches en autonomie jusqu'à 90 % du backlog fermé |
| `/task [id]` | Orchestre tout le cycle, en autonomie |
| `/task-start` | 1 · claim, branche, worktree |
| `/task-refine` | 2-3 · PO ∥ Archi, 🖍️ spec annotée |
| `/task-plan` | 4 · plan technique, 🖍️ revue du plan |
| `/task-build` | 5-6 · implémentation ∥ tests, exécution |
| `/task-review` | 7 · 🖍️ revue de code guidée |
| `/task-wrap` | 8 · doc vivante ∥ merge + déploiement local |
| `/task-close` | 9 · `bd close` + résumé |
| `/backlog` | État du backlog |

Agents (`.claude/agents/`) : `po`, `architect`, `tester`, `documentalist`, `deployer`. Skills (`.claude/skills/`) : `gitmoji`, `gitflow`, `living-doc`.
L'agent principal est l'**orchestrateur**. **Mode autonome par défaut** : spec, plan et revue de code sont auto-validés (`/code-review`), aucun arrêt 🖍️ (sauf `--revue`). Prysca n'est consultée que pour une question métier non tranchée par le PRD et coûteuse à défaire ; sinon défaut documenté + label `a-confirmer`. 3 boucles de correction max, puis tâche `blocked` et on passe à la suivante. Max 2 tâches de front (sans dépendance, chacune dans son worktree), merge séquentiel, tâches `db` jamais en parallèle entre elles.

## Règles dures

- **Push autorisé uniquement** pour les branches `feature/*` et `bd dolt push` (fait par `/task-wrap` et `/task-close`). **Jamais** de push de `main`/`develop`, jamais de `--force`. Jamais de commit direct sur `main`/`develop`.
- Commits : skill `gitmoji`, toujours `Refs: <id beads>`. Ne jamais `--no-verify`.
- Backlog uniquement dans beads (pas de TODO Markdown). Notes et décisions de chaque agent sur la tâche (`bd update <id> --append-notes`).
- Règles métier (charge, priorités, bilans) **uniquement** dans `packages/domain`, fonctions pures, tests ≥ 90 %.
- Multi-utilisateur dès le départ : `user_id` non nul et indexé sur chaque table métier, utilisateur lu dans la session, accès via repositories, test d'isolation.
- Design : tokens centralisés, aucune couleur en dur ; rouge/ambre/vert réservés à la charge ; accessibilité AA et clavier.
- Ne jamais désactiver un test pour le faire passer. Une auto-revue non validée bloque le merge.

## Revues avec Plannotator (PRD §10.7)

Spec/brief : `/plannotator-annotate docs/specs/<id>.md` · Plan : plan mode (hook) · Code : `/plannotator-review` (revue guidée) · Doc vivante : `/plannotator-annotate docs/increments/<id>-<slug>/index.html --render-html`.

## Documentation vivante (PRD §10.8)

Chaque tâche livrée ajoute `docs/increments/<id>-<slug>/index.html` (skill `living-doc`). Index : `docs/increments/index.html`, architecture : `docs/architecture/index.html`.

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:46cd31e7 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/core-concepts/sync-concepts.md for details and anti-patterns.

## Agent Context Profiles

The managed Beads block is task-tracking guidance, not permission to override repository, user, or orchestrator instructions.

- **Conservative (default)**: Use `bd` for task tracking. Do not run git commits, git pushes, or Dolt remote sync unless explicitly asked. At handoff, report changed files, validation, and suggested next commands.
- **Minimal**: Keep tool instruction files as pointers to `bd prime`; use the same conservative git policy unless active instructions say otherwise.
- **Team-maintainer**: Only when the repository explicitly opts in, agents may close beads, run quality gates, commit, and push as part of session close. A current "do not commit" or "do not push" instruction still wins.

## Session Completion

This protocol applies when ending a Beads implementation workflow. It is subordinate to explicit user, repository, and orchestrator instructions.

1. **File issues for remaining work** - Create beads for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **Handle git/sync by active profile**:
   ```bash
   # Conservative/minimal/default: report status and proposed commands; wait for approval.
   git status

   # Team-maintainer opt-in only, unless current instructions forbid it:
   git pull --rebase
   bd dolt push
   git push
   git status
   ```
5. **Hand off** - Summarize changes, validation, issue status, and any blocked sync/commit/push step

**Critical rules:**
- Explicit user or orchestrator instructions override this Beads block.
- Do not commit or push without clear authority from the active profile or the current user request.
- If a required sync or push is blocked, stop and report the exact command and error.
<!-- END BEADS INTEGRATION -->
