# Brief de contexte — numee-rgv.5 : apps/api Fastify, GET /health, couche repository filtrée par user_id

Branche : `feature/numee-rgv.5-api-fastify-health` · Epic : numee-rgv (Socle P0) · Dépend de rgv.4 (fait), rgv.2 (fait) · Débloque : rgv.6 (Better Auth) · Bug lié : numee-cin (Dockerfiles).

## 1. Existant

- `apps/api` : squelette. `package.json` `@numee/api` (type module, seul script `typecheck`, seule devDep `typescript`), `src/index.ts` = `export {}`, `tsconfig.json` étend `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, Bundler, `noEmit`). Aucun script `build`, `start`, `dev`, `test`. Aucune dépendance Fastify, Zod, `@numee/db`.
- `packages/db` (`@numee/db`, sources TS exportées directement : `main`/`exports` = `./src/index.ts`) : exporte le schéma (`users`, `userSettings`, types `User`, `UserSettings`, `New*`), `createDb(url)` -> `{ db, pool, close }`, `type Database`, `DatabaseConfigError`, `explainDatabaseError`. Helpers de schéma `idColumn`, `timestamps`, `userIdColumn` (non exportés par `index.ts`). Scripts : `db:migrate`, `db:seed` (tsx + `--env-file-if-exists=../../.env`), `test`, `test:int`. Dossier `drizzle/` (migrations 0000, 0001).
- Tests d'intégration db : `vitest.int.config.ts` (`test/**/*.int.test.ts`, `globalSetup` qui crée `numee_test`, migre, `fileParallelism: false`), `test/helpers.ts` (`testDatabaseUrl`, `assertTestDatabase` refuse tout nom non `_test`, `createTestPool`, `createTestDb`, `cleanData` qui ne vide que `user_settings` et `users`). Ces helpers ne sont pas exportés du paquet. `test/isolation.int.test.ts` illustre le style (2 utilisateurs, vérifie que chacun ne voit que ses données). Le global-setup lit `.env` racine, `TEST_DATABASE_URL` sinon `DATABASE_URL` avec la base `numee_test`.
- `packages/shared` et `packages/domain` : `shared` est un squelette vide (`export {}`, pas de `main`/`exports`, pas de Zod) ; `domain` exporte `DEFAULT_USER_SETTINGS`, `LoadPoints`.
- Racine : `test` = `test:tools` + `packages/*` ; `test:int` = `pnpm --filter @numee/db test:int` seulement. Pas de script `dev` par workspace : `pnpm dev` (`tools/dev.mjs`) lance seulement la base.
- `.env.example` : `DATABASE_URL`, `TEST_DATABASE_URL`, `API_PORT=3000`, `BETTER_AUTH_*`, `UPLOADS_DIR`, `ICAL_ENCRYPTION_KEY`.
- `docker-compose.yml` service `api` : `DATABASE_URL` vers l'hôte `db`, `API_PORT` (défaut 3000), port publié `127.0.0.1:${API_PORT}:${API_PORT}`, `depends_on db healthy`. **Aucun `healthcheck` sur `api`** : `up -d --wait` n'attend donc que « running ». Le profil `app` du `docker-compose.override.yml` exclut api/web du dev.
- `docker/api.Dockerfile` (non vérifié, commentaire en tête à retirer) : étape `deps` copie seulement manifests `apps/api`, `packages/{domain,shared,db}` puis `pnpm install --frozen-lockfile` ; étape `build` copie `tsconfig.base.json`, `apps/api`, `packages` puis `pnpm --filter @numee/api build` ; runtime `CMD pnpm --filter @numee/api start`, `USER node`, `NODE_ENV=production`, copie `/app` entier.
- `tools/deploy-local.mjs` : build compose, `up -d --wait`, puis `docker compose -f docker-compose.yml run --rm api pnpm db:migrate`, puis interroge `http://localhost:${API_PORT||3000}/health` (réessaie jusqu'à 30 s sur injoignable ou 5xx ; succès = 2xx). `decideHealth` : api déclaré mais non lancé = échec.
- ADR 0003 (Dockerfiles non vérifiables avant rgv.5/rgv.8, `deploy:local` échoue explicitement, `docker compose run api pnpm db:migrate`), ADR 0004 (`pg`, UUID v7 app, base `numee_test`, `drizzle/` à copier dans l'image api, `tsx` + `node --env-file-if-exists`). Pas d'ADR sur l'API ; pas de doc vivante API antérieure (voir `docs/increments/` de rgv.4 pour la DB).

## 2. Contraintes

- Stack PRD §8.1 : Node + TS, **Fastify**, REST, **Zod** (schémas dans `packages/shared`), Drizzle/`pg`. Toute dépendance hors stack (ex. `fastify-type-provider-zod`, `@fastify/cookie`, `pino-pretty`) = à justifier ; l'ADR 0005 couvre les choix ci-dessous.
- Règles métier uniquement dans `packages/domain` ; l'API ne fait que câbler (routes fines, repository, validation).
- **GET /health** : 200 `{ status: 'ok', database: 'up' }` si `SELECT 1` passe ; 503 `{ status: 'error', database: 'down' }` sinon (sans fuite du message `pg`, log serveur en français). Route publique (sans session). Schéma de réponse Zod dans `packages/shared`. Timeout court sur la requête de santé pour ne pas bloquer l'appelant (`deploy:local` boucle sur 5xx).
- **Validation Zod aux frontières** : env au démarrage (`API_PORT`, `DATABASE_URL`, `NODE_ENV`, erreurs en français, échec rapide), entrées (params/query/body) et sorties des routes. Pas de `any`. Un fournisseur de types Zod pour Fastify : soit un petit `validatorCompiler`/`serializerCompiler` maison (aucune dépendance, cohérent avec ADR 0003), soit `fastify-type-provider-zod` (à trancher en ADR). Version de Zod à fixer dans `packages/shared` (Zod 4 sauf contrainte).
- **Repository filtré par `user_id`** : fabrique `createRepositories(db, userId)` (ou classes liées à un `userId` fixé à la construction) ; aucune méthode n'accepte `userId` en paramètre de requête et toutes les lectures/écritures/suppressions ajoutent `where user_id = $userId` (y compris `update`/`delete` : filtre sur `id` **et** `user_id`). Premier repository concret : `user_settings` (`get`, `upsert`/`update`), seule table métier existante ; `users` accédé uniquement par id de session. Aucun import direct de `db` dans les routes (règle ESLint `no-restricted-imports` à envisager).
- **Utilisateur lu depuis la session, jamais du corps** : définir un contrat `SessionUser = { id: string }` et un décorateur/hook `request.user` (ou `getSessionUser(request)`) alimenté par un **résolveur de session injectable** (`resolveSession(request): Promise<SessionUser | null>`) passé à `buildApp({ db, resolveSession })`. rgv.5 fournit la plomberie : preHandler `requireUser` -> 401 `{ error: 'non_authentifie', message: 'Connexion requise.' }` si `null`. Implémentation par défaut = « aucune session » (tout 401) ; **rgv.6** branche Better Auth derrière ce même point d'injection. Les tests injectent un faux résolveur (par exemple en-tête de test, jamais présent dans le code de prod). Prévoir une route minimale protégée pour prouver le flux de bout en bout (par exemple `GET /me/settings`) afin que le test d'isolation passe par HTTP.
- Multi-utilisateur : `user_id` non nul + indexé déjà garanti par la DB ; ici le **test d'isolation** vit côté API.
- Port : `API_PORT` (défaut 3000), écoute sur `0.0.0.0` en conteneur (le compose publie sur 127.0.0.1 de l'hôte) ; `HOST` configurable, défaut `0.0.0.0` justifié en commentaire. Arrêt propre sur SIGTERM/SIGINT (`app.close()` + `db.close()`).
- Textes d'erreur/log en français, centralisés (un module `messages`). Pas de couleur en dur (non applicable ici). Logger Fastify (pino) JSON en prod ; ne jamais journaliser cookies/en-têtes d'auth.
- TypeScript strict ; tests unitaires ≥ ; pas d'`--no-verify`, aucun test désactivé.

## 3. Fichiers à créer / modifier

Créer :

- `apps/api/src/app.ts` : `buildApp({ db, resolveSession, logger? })` (Fastify sans écoute, testable via `inject`).
- `apps/api/src/server.ts` : point d'entrée (lit l'env, `createDb`, `listen`, arrêt propre).
- `apps/api/src/env.ts` (+ test) : schéma Zod de l'environnement, erreurs françaises.
- `apps/api/src/routes/health.ts` (+ test), `routes/me-settings.ts` (route protégée minimale, à confirmer).
- `apps/api/src/session.ts` : type `SessionUser`, type `SessionResolver`, décorateur `request.user`, preHandler `requireUser`.
- `apps/api/src/repositories/{index,user-settings}.ts` : fabrique et repository filtré par `user_id`.
- `apps/api/src/messages.ts` : textes UI/erreurs.
- `apps/api/test/*.int.test.ts` + `vitest.config.ts` (unitaires) + `vitest.int.config.ts` (intégration, mêmes principes que `packages/db` : globalSetup, base `_test`, `fileParallelism: false`).
- `packages/shared/src/health.ts` (+ `index.ts`) : schéma Zod de la réponse /health, schémas d'erreur, schéma `user_settings` (sortie/mise à jour) ; ajouter `zod`, `main`/`exports` vers `./src/index.ts`, scripts `test`.
- `docs/adr/0005-api-fastify-session-et-repositories.md` : choix du type provider Zod, point d'injection de session, forme du repository (liaison à `userId` à la construction), stratégie d'exécution (`tsx` en prod vs build `tsc`/`tsup`), accès aux helpers de test db.

Modifier :

- `apps/api/package.json` : deps `fastify`, `zod` (via shared), `@numee/db`, `@numee/shared`, `@numee/domain` si utile ; devDeps `tsx`, `vitest`, `@types/node` ; scripts `dev` (`tsx watch --env-file-if-exists=../../.env src/server.ts`), `start`, `build`, `test`, `test:int`, `typecheck`.
- `packages/db/src/index.ts` : exporter ce dont l'API a besoin (type `Database`, éventuellement `userIdColumn`/`generateId`). **Décision à prendre** pour réutiliser `createTestPool`/`cleanData` dans l'API : soit export dédié `@numee/db/testing` (nouveau point d'`exports`, sans importer Vitest), soit duplication minimale côté api. Préférer `@numee/db/testing` pour garder la garde `_test` unique ; `cleanData` devra suivre les futures tables.
- `package.json` racine : `test:int` doit lancer aussi l'API (`pnpm --filter @numee/db --filter @numee/api test:int`, exécution séquentielle car base partagée, **jamais en parallèle**) ; vérifier `test` (le filtre `./packages/*` ne couvre pas `apps/api` : ajouter `apps/*`) ; éventuellement `dev` : lancer l'API dans `tools/dev.mjs` (à confirmer ; hors périmètre strict, sinon laisser tel quel et le noter).
- `docker/api.Dockerfile`, `docker-compose.yml`, `.env.example` (voir §4, §5). Retirer le commentaire « Non vérifié ».
- `tools/` : seulement si `deploy:local` doit évoluer (voir §4) ; éviter sinon.
- `eslint.config.*` : règle interdisant l'import de `drizzle-orm`/`@numee/db` dans `routes/` si faisable sans friction.

## 4. Lien avec `deploy:local` et le Dockerfile (numee-cin à traiter ici : débloque le build)

Cause de numee-cin : `pnpm install --frozen-lockfile` compare au lockfile qui liste tous les importers (`.`, `apps/api`, `apps/web`, `packages/db`, `packages/domain`, `packages/shared`, `e2e`) ; les manifests manquants dans le contexte font échouer l'installation. Pour l'image api :

1. Étape `deps` : copier **tous** les `package.json` workspace (`apps/api`, `apps/web`, `packages/{db,domain,shared}`, `e2e`) puis `pnpm install --frozen-lockfile`. Alternative : `pnpm install --frozen-lockfile --filter @numee/api...` ne résout pas le contrôle du lockfile de manière fiable, à vérifier ; la copie de tous les manifests est la solution sûre. Le même correctif est requis dans `docker/web.Dockerfile` (qui copie `packages` entier mais pas `apps/api` ni `e2e`) : le corriger dans cette tâche (ticket demande « avec rgv.5/rgv.8 »), build web non vérifiable avant rgv.8 donc seulement l'étape install.
2. Étape runtime : l'image copie `/app` entier (y compris `node_modules`), donc `packages/db/drizzle/` est présent via `COPY packages packages` (le `.dockerignore` n'exclut pas `drizzle`). Vérifier que `.dockerignore` ne l'exclut pas, que `pnpm db:migrate` (racine -> `@numee/db`) fonctionne sans `.env` (`--env-file-if-exists`), et que `tsx` est disponible dans l'image (devDependency installée car pas de `--prod`). Choisir entre : (a) garder tsx en runtime (simple, cohérent avec `@numee/db` exporté en TS source) ; (b) `build` bundle (tsup/esbuild) : nécessite de compiler aussi les paquets workspace TS. Recommandation : (a), `start` = `tsx src/server.ts`, `build` = `tsc --noEmit` (contrôle de type, requis car le Dockerfile appelle `pnpm --filter @numee/api build`), consigné en ADR 0005 avec le coût (image plus lourde, démarrage un peu plus lent).
3. `start` doit **ne pas** dépendre de `.env` (variables fournies par compose) : `tsx src/server.ts` sans `--env-file`. `CMD ["pnpm","--filter","@numee/api","start"]` reste valable ; vérifier `pnpm` sous `USER node` (corepack : cache à `~/.cache` ; peut nécessiter `COREPACK_HOME` ou une activation `corepack prepare` avant `USER node`).
4. Healthcheck : ajouter un `healthcheck` au service `api` du compose (par exemple `node -e "fetch('http://127.0.0.1:'+process.env.API_PORT+'/health')..."`, l'image slim n'a pas `curl`) pour que `up -d --wait` attende la santé réelle ; sinon `deploy:local` s'appuie sur sa boucle de 30 s (déjà en place). À trancher ; la version minimale sans healthcheck est acceptable.
5. Vérification attendue : `pnpm deploy:local` bout en bout (build, up, migrations, `/health` 200). Étapes 1 à 4 de `deploy-local.mjs` n'ont pas besoin de changement si `/health` et `db:migrate` fonctionnent ; `pnpm db:migrate` dans le conteneur doit atteindre l'hôte `db` via `DATABASE_URL` du compose.
6. Fermer numee-cin via cette tâche (note beads) si le build api passe ; le volet web restant (build web) sera finalisé par rgv.8.

## 5. Tests attendus

- Unitaires (`pnpm test`) : `env.ts` (valeurs par défaut, `API_PORT` invalide, `DATABASE_URL` absente, messages français), `/health` avec base simulée (200 puis 503), preHandler `requireUser` (sans session = 401, avec = passe, `userId` du corps ignoré), schémas Zod partagés.
- Intégration Postgres Docker (`pnpm test:int`, base `numee_test`) :
  - `/health` 200 contre la vraie base ; 503 quand le pool est fermé/cassé.
  - **Isolation** : 2 utilisateurs avec `user_settings` distincts ; via le repository ET via HTTP (faux résolveur), A ne lit/modifie que ses données ; un `userId` forgé dans le corps/query/params est ignoré ; `update`/`delete` ciblant un `id` de B depuis A n'affecte aucune ligne (0 ligne, 404). Un test de structure sur le repository : toutes ses méthodes d'accès filtrent par `user_id` (garde-fou pour les futures tables).
  - Démarrage/arrêt propre de `server` (fermeture du pool).
- E2E/déploiement : `pnpm deploy:local` manuel documenté dans la note beads (Docker requis).

## 6. Points d'attention / risques

- Ordre de démarrage : la base peut être joignable mais non migrée ; `/health` vérifie la connexion (`SELECT 1`), pas le schéma. Décider si l'on vérifie aussi la présence des migrations (non requis par la tâche ; défaut : non).
- Concurrence des tests d'intégration : db et api partagent `numee_test` ; `cleanData` de db ne vide que 2 tables. Lancer db puis api en séquence (jamais en parallèle), et ne pas ouvrir deux `globalSetup` simultanés. Réutiliser la même garde `_test`.
- `@numee/db` et `@numee/domain` sont consommés en TS source : `tsx` (runtime) et Vitest (tests) le gèrent ; `tsc --noEmit` doit résoudre les `.js` des imports relatifs de `packages/db/src` (déjà le cas, Bundler). Attention aux extensions `.js` dans les imports internes.
- Rien ne doit lire l'utilisateur ailleurs que dans `request.user` ; rgv.6 remplacera seulement `resolveSession` (Better Auth lit le cookie httpOnly) et ajoutera `session`/`account`/`verification` (ADR 0004 §2). Concevoir `SessionUser` minimal pour ne pas contraindre Better Auth.
- Erreurs : gestionnaire global Fastify qui renvoie un JSON uniforme `{ error, message }` en français, sans stack ni détail SQL ; erreurs de validation Zod -> 400 avec champs en cause.
- CORS : le web passe par le proxy nginx `/api` en prod et Vite en dev ; si l'API est appelée sous `/api`, décider du préfixe maintenant (le `deploy:local` interroge `/health` **sans préfixe** sur l'API directement ; nginx proxie `/api`, voir `docker/nginx.conf.template` : vérifier s'il retire le préfixe). Défaut : routes à la racine (`/health`, `/me/...`), préfixe géré par le proxy.
- Pas de documentation d'API externe (OpenAPI) dans cette tâche ; à ajouter plus tard si besoin.
- Label `a-confirmer` : aucune décision métier ouverte ; décisions techniques tranchées par ADR 0005, pas de question à Prysca.
- Livrables process : ADR 0005, doc vivante `docs/increments/numee-rgv.5-api-fastify-health/index.html` (skill `living-doc`), notes beads, commits gitmoji avec `Refs: numee-rgv.5`.
