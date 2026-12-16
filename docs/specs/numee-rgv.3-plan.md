# Plan technique — numee-rgv.3 : Docker Compose, Postgres 16, .env, scripts

Branche `feature/numee-rgv.3-docker-compose-postgres`. Réf. : spec `numee-rgv.3.md`, brief `numee-rgv.3-brief.md`, PRD §7, §8.2, §9. Tâche d'outillage : aucune règle métier, aucun schéma Zod, aucune table.

## Décisions (ADR 0003 à rédiger en même temps que l'étape 1)

ADR `docs/adr/0003-outillage-docker-scripts-node.md` (statut proposé) :

1. **Scripts d'orchestration en Node sans dépendance** (`tools/*.mjs`, `node:child_process`, `node:http`) plutôt qu'en shell ou en paquet npm : messages français centralisés, portable, testable avec Vitest (déjà présent), `pnpm check` reste vert. Le Makefile n'est qu'un alias.
2. **Pas de paquet de serveur statique** pour `docs:serve` : `node:http` (aucune dépendance ajoutée, donc aucune déviation de stack).
3. **Dockerfiles multi-étapes rédigés mais non vérifiables** tant que rgv.5 (api) et rgv.8 (web) ne fournissent pas de script `build`/`start`. Seuls `docker compose config` et le démarrage de `db` sont validés ici. Web de prod = nginx + proxy `/api` (à confirmer avec rgv.8).
4. **Override de dev par profils** : `api` et `web` portent le profil `app` dans `docker-compose.override.yml`. Un `docker compose up` en dev ne lance que `db`. `deploy:local` utilise `-f docker-compose.yml` (sans override, donc sans profil, tout démarre). Aucune déviation de la stack (Docker, Compose, Postgres 16 prévus par le PRD §8/§9).

## Étapes ordonnées (un commit gitmoji par étape, `Refs: numee-rgv.3`)

1. **ADR 0003** : 📝 `docs/adr/0003-outillage-docker-scripts-node.md`.
2. **`.env.example`** + `.gitignore` (ajout `backups/`) : 🔧. Variables (commentaire français chacune, valeurs factices) : `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` (5432, port hôte), `DATABASE_URL` (hôte `localhost`, pour `pnpm dev`), `API_PORT` (3000), `WEB_PORT` (5173 dev), `WEB_CONTAINER_PORT` (8080), `UPLOADS_DIR`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ICAL_ENCRYPTION_KEY`, `DOCS_PORT` (4000). Le service `api` du compose surcharge `DATABASE_URL` avec l'hôte `db`, construit depuis les variables `POSTGRES_*`.
3. **`docker-compose.yml`** : 🐳. Services :
   - `db` : `postgres:16`, volume nommé `pgdata` sur `/var/lib/postgresql/data`, variables `POSTGRES_*` via `${VAR:?message}`, healthcheck `pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB` (interval 5s, retries 10, start_period 5s), `restart: unless-stopped`.
   - `api` : build `docker/api.Dockerfile`, `depends_on: db: condition: service_healthy`, `DATABASE_URL` vers `db:5432`, volume `uploads` monté sur `/data/uploads`, port `127.0.0.1:${API_PORT}`.
   - `web` : build `docker/web.Dockerfile`, `depends_on: api`, port `127.0.0.1:${WEB_PORT}:8080`.
   - Volumes nommés `pgdata`, `uploads`. Pas de `down -v` dans les scripts.
4. **`docker-compose.override.yml`** : 🐳. `db` publié sur `127.0.0.1:${POSTGRES_PORT:-5432}:5432` ; `api` et `web` en `profiles: [app]`. Le compose complet ne publie pas la base (isolation, brief §4) ; en dev, seul l'override l'expose.
5. **Dockerfiles et `.dockerignore`** : 🐳 `docker/api.Dockerfile` (étapes `deps` / `build` / `runtime`, `corepack enable`, `pnpm install --frozen-lockfile`, `pnpm --filter @numee/api build`, utilisateur non root), `docker/web.Dockerfile` (build Vite, puis nginx) + `docker/nginx.conf` (SPA fallback, proxy `/api`), `.dockerignore` (node_modules, .git, .env, backups, docs). En-tête de commentaire : « non vérifié tant que rgv.5 / rgv.8 ne sont pas livrés ». Vérifier le nom réel des paquets (`pnpm -r ls`) avant de figer `--filter`.
6. **Utilitaires partagés** `tools/lib/env.mjs` et `tools/lib/docker.mjs` : ✨ fonctions `requireEnvFile()` (CA5 : « Fichier .env introuvable. Copiez .env.example en .env puis relancez. », sortie 1), `requireDocker()` (`docker info`, « Docker n'est pas démarré. », sortie 1), `run(cmd, args)` avec code de sortie propagé. Les fonctions pures (parse `.env`, décision d'étape) sont séparées des effets de bord pour être testables.
7. **Scripts** : ✨
   - `tools/dev.mjs` : `requireEnvFile` (pas de copie silencieuse : CA5 exige l'échec ; la copie `cp -n` du brief est exposée dans la commande `make env` et documentée dans le README, voir écart ci-dessous), `requireDocker`, `docker compose up -d --wait db`, puis `pnpm -r --parallel --if-present dev` (sort 0 si aucune app n'a de `dev`, en l'affichant).
   - `tools/deploy-local.mjs` : `requireEnvFile`, `requireDocker`, puis `docker compose -f docker-compose.yml build`, `up -d --wait`, migrations (si le script racine `db:migrate` existe, sinon « Étape ignorée : migrations non disponibles. »), santé (`GET http://localhost:${API_PORT}/health` avec 30 s de tentatives ; si le service `api` n'est pas lancé ou si la route répond 404, « Étape ignorée : santé non disponible. » ; autre échec = sortie non nulle). Les étapes `build`/`up` échouent réellement (sortie non nulle) : tant que les Dockerfiles ne sont pas verifiables, l'échec est attendu et signalé, jamais masqué (CA6).
   - `tools/db-backup.mjs`, `tools/db-restore.mjs` : message squelette « Squelette : sauvegarde non implémentée (numee-c9g.2). » ; restore sans argument : « Indiquez le fichier de sauvegarde à restaurer. », sortie 1. Avec argument : message squelette, sortie 0 sans rien exécuter.
   - `tools/serve-docs.mjs` : `node:http`, racine `docs/`, port `DOCS_PORT` (défaut 4000), `127.0.0.1`, types MIME (html, css, js, json, svg, png), `/` vers `index.html` du dossier, protection contre la traversée de chemin (`..` renvoie 403), 404 sinon. N'exige ni Docker ni `.env`.
8. **`package.json` racine** : 🔧 scripts `dev`, `deploy:local`, `db:backup`, `db:restore`, `docs:serve` (+ `test:tools` : `vitest run tools`). Ajouter `test:tools` à `check`. Pas de `db:migrate` ici (rgv.4).
9. **Makefile** : 🔧 alias minces, `.PHONY` : `dev`, `deploy`, `backup`, `restore`, `docs`, `env` (`cp -n .env.example .env`), chacun appelle `pnpm <script>`. Pas de logique dupliquée.
10. **Tests Vitest** `tools/*.test.mjs` : ✅ fonctions pures (message `.env` manquant, décision des étapes ignorées, `restore` sans argument), serveur de docs sur un port éphémère (200 sur `/`, 404, 403 sur traversée).
11. **README** : 📝 démarrage rapide (`cp .env.example .env`, `pnpm dev`, ports, nettoyage sans `-v`).
12. **Lint/format/typecheck** : `pnpm check` vert (ajuster `eslint.config.mjs` pour les `.mjs` Node si besoin, sans désactiver de règle). Vérifications ci-dessous. Notes beads (`bd update numee-rgv.3 --append-notes`) : câblage restant (rgv.4 migrations, rgv.5 `/health` et build api, rgv.8 build web).

Écart assumé : le brief propose `cp -n .env.example .env` automatique dans `dev`/`deploy:local`, mais CA5 impose l'échec avec message si `.env` est absent. CA5 prime : pas de copie automatique, `make env` fournit la commande.

## Couverture des critères

| CA  | Réalisé par               | Vérification                                                                                                                                                                                                                                                             |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CA1 | étapes 3, 4, 7            | `cp .env.example .env && pnpm dev` : `docker compose ps` montre `db` healthy, `api`/`web` absents ; connexion `docker compose exec db psql -U $POSTGRES_USER -d $POSTGRES_DB -c 'select 1'` et depuis l'hôte via `localhost:$POSTGRES_PORT` (`pg_isready` si disponible) |
| CA2 | étape 3 (volume `pgdata`) | créer une table + ligne, `docker compose stop` puis `up -d --wait db` (puis `down` sans `-v`), relire la ligne                                                                                                                                                           |
| CA3 | étape 2                   | revue : toute variable de `docker-compose*.yml` et `tools/` figure dans `.env.example` (grep `\${` et `process.env`), commentaires français ; `git check-ignore .env` OK, `git ls-files .env.example` listé                                                              |
| CA4 | étape 3                   | `docker compose -f docker-compose.yml config` valide avec `db`, `api`, `web`, volumes `pgdata` et `uploads` (monté sur `api`) ; avec override : `docker compose --profile app config` valide aussi                                                                       |
| CA5 | étapes 6, 7               | renommer `.env` temporairement : `pnpm dev` et `pnpm deploy:local` sortent en 1 avec le message ; test Vitest                                                                                                                                                            |
| CA6 | étape 7                   | exécution réelle : migrations et santé affichent « Étape ignorée » ; build en échec = code non nul (vérifié) ; test Vitest sur la logique des étapes                                                                                                                     |
| CA7 | étape 7                   | `pnpm docs:serve &` puis `curl -s -o /dev/null -w '%{http_code}' http://localhost:4000/` = 200 ; arrêter uniquement le processus lancé ; test Vitest                                                                                                                     |
| CA8 | étape 7                   | `pnpm db:backup` (message, 0) ; `pnpm db:restore` (sortie 1, message) ; `pnpm db:restore x.sql` (squelette, 0)                                                                                                                                                           |

## Risques

- **Dockerfiles non verifiables** : `deploy:local` échouera au `build` jusqu'à rgv.5/rgv.8. Mitigation : échec explicite documenté, notes beads, ADR.
- **Port 5432 occupé** sur le poste : `POSTGRES_PORT` configurable ; `dev` affiche un message si `up` échoue.
- **`DATABASE_URL` double** (hôte `localhost` vs `db`) : surcharge explicite dans le service `api`, commentée dans `.env.example`.
- **Interpolation Compose** : `${VAR:?}` casse `docker compose config` si `.env` absent ; utiliser `--env-file .env.example` pour la validation CA4 en CI.
- **pnpm 12 / `--if-present` en récursif** sur zéro script : vérifier le code de sortie réel à l'étape 7.
- **Fichiers hors périmètre** : ne pas embarquer `.envrc`, `.beads/issues.jsonl`, `AGENTS.md`.
