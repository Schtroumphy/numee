# Brief de contexte — numee-rgv.3 : Docker Compose Postgres, .env.example, scripts

Branche : `feature/numee-rgv.3-docker-compose-postgres` · Epic : numee-rgv (Socle P0) · Dépend de rgv.2 (fait)
Débloque : rgv.4 (packages/db), rgv.10 (CI locale), c9g.2 (backup/restore complet).

## 1. Existant

Aucun existant Docker : ni `docker-compose*.yml`, ni `docker/`, ni `.env.example`, ni Dockerfile, ni Makefile.

Monorepo livré par rgv.2 :

- `package.json` racine : scripts `typecheck`, `lint`, `format`, `check`, `test:commitlint`, `prepare`. Aucun `dev`, `deploy:local`, `db:*`, `docs:serve`. Node >= 22, pnpm 12.23.0.
- `apps/api`, `apps/web`, `packages/{db,domain,shared}`, `e2e` : squelettes vides (`package.json` avec seul script `typecheck`, `src/index.ts` = `export {}`). Pas de Fastify, Vite, Drizzle ni script `dev`/`build`/`start`.
- `.gitignore` ignore déjà `.env` et `.env.*` avec exception `!.env.example`.
- `docs/` : seul `docs/` existe pour `docs:serve` (port 4000) ; `docs/increments/index.html` et `docs/architecture/index.html` servent de pages d'entrée.
- ADR existants : 0001 (commits), 0002 (versions Node/pnpm). Docker 29.9.3 installé en local.
- `.envrc` (perso, `CLAUDE_CONFIG_DIR`) : hors périmètre, ne pas committer ; `.beads/issues.jsonl` et `AGENTS.md` modifiés : ne pas les embarquer.

## 2. Flux cible (PRD §7, §9)

- `docker compose up` : `db` (Postgres 16, volume persistant, healthcheck), `api`, `web`, volume `uploads` (images vision board, monté sur `api`).
- `docker-compose.override.yml` (chargé automatiquement) : dev, expose `db` seule sur `localhost:5432`, `api` et `web` sous profil désactivé pour que `docker compose up` ne les lance pas ; `pnpm dev` = `docker compose up -d --wait db` puis api et web en local (hot reload).
- `pnpm deploy:local` : build, `docker compose up -d` (hors override : `-f docker-compose.yml`), migrations, health check `GET /health`.
- `pnpm db:backup` / `db:restore` : squelette (`pg_dump` / `psql` via `docker compose exec db`), version fiable et testée = c9g.2.
- `pnpm docs:serve` : serveur HTTP statique sur `docs/`, port 4000.

## 3. Fichiers à créer / modifier

Créer :

- `docker-compose.yml` : services `db` (image `postgres:16`, volume nommé `pgdata`, healthcheck `pg_isready`, variables via `.env`), `api` et `web` (build depuis `docker/`), volume nommé `uploads`.
- `docker-compose.override.yml` : voir §2.
- `.env.example` : `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `DATABASE_URL`, `API_PORT`, `WEB_PORT`, `UPLOADS_DIR`, secrets Better Auth (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`), clé de chiffrement iCal (PRD §7), valeurs factices uniquement.
- `docker/api.Dockerfile`, `docker/web.Dockerfile` (+ `.dockerignore` racine), voir §4.
- `docker/backup.sh`, `docker/restore.sh` (squelettes), `tools/serve-docs.mjs` (ou équivalent sans dépendance lourde).
- `Makefile` : alias minces vers les scripts pnpm (`make dev`, `make deploy`...), aucune logique dupliquée.
- ADR `0003` si choix structurant (serveur de docs, stratégie Dockerfile).

Modifier : `package.json` racine (scripts `dev`, `deploy:local`, `db:backup`, `db:restore`, `docs:serve`), `.gitignore` (ajouter `backups/`), `README.md` (démarrage rapide).

## 4. Points d'attention

- **Pas de Dockerfile ni de code runnable pour `api`/`web`** : ils ne peuvent pas encore être construits. Aucune app n'a de script `build`/`start` (rgv.5 et rgv.8). Écrire des Dockerfiles multi-étapes pnpm (`corepack`, `pnpm install --frozen-lockfile`, `pnpm --filter ... build`) mais les marquer non vérifiables tant que rgv.5/rgv.8 ne sont pas livrés. Valider seulement `docker compose config` et le démarrage de `db`. Ne pas inventer de code applicatif.
- **Scripts dépendants d'autres tâches** : `pnpm dev` (api/web locaux) et `deploy:local` (migrations = `db:migrate` de rgv.4, `/health` de rgv.5) : écrire les scripts tolérants (`pnpm -r --parallel --if-present dev`, étapes migrate/health ignorées avec message clair si absentes) et documenter le câblage restant dans les notes beads.
- **Secrets** : `.env.example` versionné avec valeurs factices ; `.env` jamais commité. Ajouter une copie auto `cp -n .env.example .env` dans `dev`/`deploy:local`.
- **Isolation des ports** : `db` publié sur `127.0.0.1` seulement, port configurable (conflit 5432 possible).
- **Réseau** : `api` joint la base par le hostname `db`, alors que `pnpm dev` utilise `localhost` : deux `DATABASE_URL` à distinguer (variable surchargée dans le service `api`).
- **Portabilité du volume de sauvegarde** : dump via `docker compose exec -T db pg_dump` (pas de client Postgres requis sur l'hôte), fichiers dans `backups/` ignoré par git.
- **docs:serve** : préférer un petit script Node sans dépendance (`node:http`) plutôt qu'un paquet ajouté ; lint/format/typecheck racine doivent rester verts (`pnpm check`).
- **Tests** : pas de logique métier. Vérifs : `docker compose config -q`, `docker compose up -d --wait db` puis `pg_isready`, `pnpm docs:serve` répond 200 sur `:4000`, persistance du volume après `down`/`up`. Éventuel test Vitest du script de docs si non trivial.
- Commits gitmoji (🐳 docker, 🔧 config), `Refs: numee-rgv.3`, pas de `--no-verify`.

## 5. Questions ouvertes (défauts proposés, label `a-confirmer` si besoin)

- Makefile en plus des scripts pnpm : oui, alias minces (le descriptif beads le mentionne).
- Ports par défaut : db 5432, api 3000, web 5173 (dev) / 8080 (conteneur nginx), docs 4000 ; tous surchargeables dans `.env`.
- Image web de production : nginx servant le build Vite avec proxy `/api` vers `api` (à confirmer avec rgv.8).
