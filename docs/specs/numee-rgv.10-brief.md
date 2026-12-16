# Brief de contexte — numee-rgv.10 : CI locale et Playwright (premier parcours de connexion)

Branche : `feature/numee-rgv.10-ci-playwright` · Epic : numee-rgv (Socle P0) · Dépend de rgv.3 (Docker) et rgv.8 (web), fait · Débloque : rgv.11 (doc vivante). Description beads : script pnpm de CI locale, Vitest + Postgres Docker pour l'intégration, Playwright configuré avec un premier parcours (connexion). PRD §8 (Playwright), §10 (E2E par parcours clé, `pnpm test:e2e`).

## 1. Existant

### Scripts racine (`package.json`)

- `check` = `typecheck && lint && format && test:tools` (pas de test des paquets, pas d'intégration, pas d'e2e).
- `test` = `test:tools` puis `pnpm --filter "./packages/*" --filter "./apps/*" --if-present test` (unitaires, ne touche pas `e2e/`).
- `test:int` = `@numee/db test:int` puis `@numee/api test:int` (séquentiels, base `numee_test`).
- `test:e2e` : **absent** (cité dans le PRD et CLAUDE.md). Pas de script de CI locale.
- `deploy:local` = `tools/deploy-local.mjs` : build, `up -d --wait`, migrations (`compose run --rm api pnpm db:migrate`), sonde santé, sonde web.
- Versions : Node 22.22.3 (`.nvmrc` 22, engines `>=22.9`), pnpm 12.23.0 (`packageManager`), `engine-strict=true` (ADR 0002). Workspaces : `apps/*`, `packages/*`, `e2e`.

### `e2e/`

Existe, squelette seul : `package.json` (`@numee/e2e`, seul script `typecheck`, devDependency `typescript`), `tsconfig.json` (étend `tsconfig.base.json`, `include: ["src"]`), `src/index.ts` = `export {};`. Aucun Playwright installé : `@playwright/test` n'est dans aucun `package.json` ni dans `node_modules`. Aucune config, aucun test.

### `tools/`

`dev.mjs`, `deploy-local.mjs`, `db-backup.mjs`, `db-restore.mjs`, `serve-docs.mjs`, `verify-hooks.sh`, tests `*.test.mjs` (Vitest, lancés par `test:tools`). `tools/lib/` : `docker.mjs` (`run` = spawnSync héritant des flux, cwd = racine ; `requireDocker`), `env.mjs` (`ROOT`, `parseEnv`, `loadEnv` = `.env` fusionné sous `process.env`, `requireEnvFile`), `deploy.mjs` (fonctions pures `decideMigrations/Health/WebProbe/Secret` + tests). Convention ADR 0003 : scripts Node sans dépendance, logique de décision pure et testée, messages en français. Un script e2e (`tools/e2e.mjs`) s'inscrirait naturellement ici.

### Docker Compose

- `docker-compose.yml` (`name: numee`) : `db` (postgres:16, volume `pgdata`, healthcheck `pg_isready` 5 s), `api` (build `docker/api.Dockerfile`, `depends_on db healthy`, healthcheck `fetch /health`, port publié `127.0.0.1:${API_PORT:-3000}`), `web` (nginx, IP fixe `172.28.0.10` sur subnet `172.28.0.0/16`, port `127.0.0.1:${WEB_PORT:-5173}:${WEB_CONTAINER_PORT:-8080}`, proxy `/api/` vers `api`, préfixe retiré, pose `X-Real-IP`). **La base n'est pas publiée** : volontaire (production locale, surface minimale) ; les migrations passent donc par `compose run --rm api`.
- `docker-compose.override.yml` (chargé automatiquement) : publie `db` sur `127.0.0.1:${POSTGRES_PORT:-5432}` et met `api`/`web` sous profil `app` (le dev ne lance que `db`). `deploy:local` contourne l'override avec `-f docker-compose.yml`.
- Le compose exige `POSTGRES_*`, `BETTER_AUTH_SECRET`, `ICAL_ENCRYPTION_KEY` (erreur `:?` sinon). `AUTH_TRUSTED_PROXIES` est **forcé** à `172.28.0.10` côté api (la valeur de `.env` est ignorée). `AUTH_RATE_LIMIT_MAX` (défaut 5) et `AUTH_RATE_LIMIT_WINDOW_S` (défaut 60) sont transmis depuis `.env`.
- Contraintes d'une seconde stack : subnet `172.28.0.0/16` et IP `172.28.0.10` codés en dur (collision de réseau si deux projets tournent), ports publiés fixes via `API_PORT`/`WEB_PORT`, `name: numee` (projet = volumes `numee_pgdata`/`numee_uploads`). Un autre `-p`/`name` donne des volumes distincts mais le même subnet ; il faudra rendre subnet et IP paramétrables ou ne pas utiliser le compose complet.
- État de la machine : conteneur `numee-db-1` (127.0.0.1:5432) en marche ; d'autres projets (supabase) occupent 54421-54424. Pas de Playwright dans le dépôt, mais un cache `~/Library/Caches/ms-playwright` contient chromium 1234/1255 (~380 Mo chacun), headless shell, webkit, ffmpeg (autres projets/outils, versions probablement différentes de celle qu'installera `@playwright/test`).

### `.env`

Variables présentes : `POSTGRES_USER/PASSWORD/DB/PORT`, `DATABASE_URL` (hôte, `localhost:5432/numee`), `API_PORT`, `WEB_PORT`, `WEB_CONTAINER_PORT`, `UPLOADS_DIR`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ICAL_ENCRYPTION_KEY`, `DOCS_PORT`. Absentes du `.env` local mais documentées dans `.env.example` : `TEST_DATABASE_URL`, `AUTH_TRUSTED_ORIGINS`, `AUTH_RATE_LIMIT_MAX`, `AUTH_TRUSTED_PROXIES`, `AUTH_RATE_LIMIT_WINDOW_S`, `API_HOST` (défauts applicatifs). `BETTER_AUTH_SECRET` factice (`change-me-…`) : refusé si `NODE_ENV=production` (l'image api tourne en production ; `deploy:local` le détecte via `decideSecret`). Une stack e2e en conteneurs devra donc fournir un secret non factice (généré à la volée, jamais committé) ; une stack e2e en processus hôte (`tsx`, NODE_ENV dev) tolère le factice. `BETTER_AUTH_URL` / `AUTH_TRUSTED_ORIGINS` doivent correspondre à l'origine réellement utilisée par le navigateur (Origin vérifié sur les POST d'auth).

### Auth web (ADR 0007, 0008, brief rgv.9)

- Routes web : `/connexion` et `/inscription` (publiques, `RedirectIfAuthenticated`), tout le reste sous `RequireAuth` (`/` redirige vers `HOME_PATH`, pages `aujourdhui`, `semaine`, `mois`, `annee`, `suivi`, `*` NotFound). Non connecté : redirection `/connexion?retour=<chemin>` (cible validée par `safeReturnPath`). Déconnexion : `POST /auth/sign-out`, purge du cache, retour `/connexion`.
- API même origine : le navigateur appelle `/api/auth/*` ; nginx (ou proxy Vite en dev, `buildProxy`) retire `/api`. Session = cookie httpOnly, 30 j, `autoSignIn` à l'inscription (donc inscrire un utilisateur le connecte).
- **Limitation de débit** : 5 requêtes / 60 s par IP sur `/auth/sign-in/*` et `/auth/sign-up/*`, stockage mémoire (réinitialisée au redémarrage de l'api), 429 + `Retry-After` en français. L'IP vient de `X-Real-IP` seulement si le pair TCP est dans `AUTH_TRUSTED_PROXIES` (défaut : boucle locale). Impact e2e : tous les tests partagent l'IP 127.0.0.1 ; plus de 5 inscriptions + connexions par minute déclenchent des 429 (chaque test « connexion » consomme 1 à 2 appels, un utilisateur par test = 2). Le parcours de connexion doit aussi pouvoir tester le 429 sans polluer les autres.
- Messages d'erreur centralisés dans `apps/web/src/i18n/fr.ts` ; sélecteurs e2e à privilégier : rôles/labels accessibles (cohérent avec l'accessibilité exigée).

### Tests d'intégration et pièges connus

- `test:int` : global-setup `@numee/db/testing` crée `numee_test` (nom doit finir par `_test`, `assertTestDatabase`), migre, `cleanData` vide `session/account/verification/user_settings/users`. Base **partagée** : ne jamais lancer deux suites d'intégration en parallèle (db puis api déjà chaînés séquentiellement). Cohabite avec la base de dev `numee` dans le même Postgres (port 5432, conteneur `db`).
- Avant `test:int` : `docker compose stop web api && docker compose up -d --wait db` (seule la base doit tourner ; sinon conflits de ports/ressources et état résiduel). La CI locale doit encapsuler cette précondition (ou la vérifier) plutôt que de la laisser en connaissance tacite.
- Les tests d'intégration ne sont « jamais ignorés » : une base injoignable est une erreur explicite.

### Décisions déjà actées touchant cette tâche

- ADR 0006 §« alternatives » : Playwright + axe (contrastes et mise en page réels, non vérifiables en jsdom) renvoyé à rgv.10 ; ADR 0006 conséquences : vérification visuelle/Playwright utile.
- ADR 0008 §10 : e2e Playwright renvoyés à rgv.10 ; helper de mock `mockApiFetch` côté tests unitaires (ne sert pas à l'e2e, qui frappe la vraie API).
- ADR 0007 §11 : limitation de débit mémoire, IP de confiance ; ADR 0003 : scripts Node sans dépendance, compose sans publication de la base.
- Aucun ADR n'existe sur l'e2e ni la CI : un ADR (stack e2e isolée, Playwright en nouvelle devDependency) sera nécessaire. Playwright est déjà dans la stack du PRD §8, donc pas de déviation, mais le choix d'isolation est structurant.

## 2. Options d'architecture pour la stack e2e isolée

Objectif : exécuter les parcours sans toucher à la base de dev `numee` (données de Prysca), sans entrer en collision avec `numee_test`, avec des ports qui ne bloquent pas `pnpm dev`/`deploy:local`, et de façon reproductible.

### Option A — Processus hôte : base `numee_e2e` dans le Postgres existant, api et web lancés par Playwright (`webServer`)

- `numee_e2e` créée/migrée par un global-setup (réutilise `setupTestDatabase`-like avec garde de nom `_e2e`), api via `tsx src/server.ts` avec `DATABASE_URL`=numee_e2e, `API_PORT` dédié (ex. 3100), web via `vite build` + `vite preview` (ou `vite dev`) sur port dédié (ex. 5273) dont le proxy cible l'API 3100.
- Pour : rapide (pas de build d'image), pas de réseau Docker, trusted proxies par défaut = loopback donc IP stable, `NODE_ENV` dev (secret factice toléré), `webServer` de Playwright gère démarrage/arrêt et `reuseExistingServer`. Rate limit réglable par variable d'environnement dédiée au processus.
- Contre : ne teste pas nginx ni l'image de prod (proxy Vite ≠ nginx : réécriture de `/api`, `X-Real-IP`), dépend de ce que le Postgres dev tourne sur 5432 (même instance que dev/test : charge, mais bases distinctes).

### Option B — Projet compose séparé complet (`-p numee-e2e`, fichier `docker-compose.e2e.yml`)

- db + api + web propres, volumes distincts, ports hôte distincts, `down -v` pour nettoyer ; fidèle à la prod (nginx, image api `NODE_ENV=production`).
- Pour : isolation totale (base, réseau, volumes), proche de `deploy:local`, aucun risque sur la base de dev.
- Contre : subnet `172.28.0.0/16` et IP `172.28.0.10` codés en dur → collision avec la stack dev ; il faut paramétrer (variables ou réseau dédié `172.29.0.0/16`) et `AUTH_TRUSTED_PROXIES` ; build des images à chaque run (lent, dépend du réseau pour les couches), secret non factice à générer, démarrage 30-90 s ; plus lourd à maintenir (2e fichier compose à garder aligné).

### Option C — Hybride (recommandée) : Postgres existant + base dédiée `numee_e2e`, api et web **en conteneurs ou hôte selon un mode**, démarrés par un script `tools/e2e.mjs`

Version simple à livrer pour rgv.10 : option A comme mode par défaut (`pnpm test:e2e`), avec `playwright.config.ts` qui utilise `webServer` ; base `numee_e2e` recréée à chaque run (DROP/CREATE + migrations) ; ports distincts via `E2E_API_PORT`/`E2E_WEB_PORT` (défauts 3100/5273, `strictPort`). Option B laissée en évolution (ADR « alternatives », éventuellement `pnpm test:e2e:stack` plus tard) pour valider nginx/prod.

### Recommandation

**Option A**, encadrée par un script `tools/e2e.mjs` (vérifie Docker/Postgres, lance `up -d --wait db` seul, prépare `numee_e2e`, lance Playwright, ne démarre jamais api/web conteneurisés). Justification : Socle P0, un seul parcours (connexion), exigence de rapidité et de robustesse locale ; la fidélité nginx est déjà couverte par la sonde web de `deploy:local`. Garde de sécurité : refuser tout `DATABASE_URL` dont la base ne finit pas par `_e2e` (miroir de `assertTestDatabase`). Nettoyage : base recréée avant la suite (pas de dépendance à l'ordre) ; en test, un utilisateur par test avec e-mail unique (`e2e+<uuid>@numee.test`), supprimé via SQL (cascade `users`) ou API de test en `afterAll`, ou simplement recréation de base au prochain run.

### Gestion de la limitation de débit en test

1. **Relever `AUTH_RATE_LIMIT_MAX` pour la stack e2e** (ex. 1000) sauf pour un projet/une instance dédiée testant le 429 : simple, réutilise l'existant, ne change pas le code de prod. Recommandé.
2. Lancer une deuxième instance api (port distinct) avec `AUTH_RATE_LIMIT_MAX=3`, `WINDOW_S=60` pour le seul test « trop de tentatives », ou le tester uniquement en intégration (déjà couvert par `auth.int.test.ts`, à confirmer) et ne pas le dupliquer en e2e.
3. Fenêtre courte (`AUTH_RATE_LIMIT_WINDOW_S=1`) : fragile (flaky), déconseillé.
4. Contourner via `X-Real-IP` forgé : impossible par conception (pair de confiance), et ne pas affaiblir la sécurité pour les tests.

Aucune modification du code de production n'est nécessaire pour ces options.

### Navigateurs Playwright

- `@playwright/test` (nouvelle devDependency de `e2e/` uniquement, pas à la racine) télécharge ses navigateurs dans `~/Library/Caches/ms-playwright` via `pnpm exec playwright install chromium` (aussi `--with-deps` sous Linux). Chromium seul : ~150-180 Mo compressés téléchargés, ~350-400 Mo installés, plus le headless shell (~200 Mo) ; la révision exacte dépend de la version du paquet : le cache existant (1234/1255) ne sera réutilisé que si la révision correspond.
- Nécessite le réseau au premier install (CDN Playwright) ; **hors ligne** : possible seulement si la révision est déjà en cache ; sinon échec. Mitigations : script qui détecte l'absence de navigateur et affiche un message français clair (« Lancez `pnpm --filter @numee/e2e exec playwright install chromium` »), `PLAYWRIGHT_BROWSERS_PATH` configurable, projet limité à Chromium (pas Firefox/WebKit). `postinstall` auto-téléchargement déconseillé (ralentit `pnpm install`, casse `engine-strict`/hors ligne). pnpm 12 : vérifier `allowBuilds` (le paquet playwright n'a pas de postinstall bloquant mais le contrôler à l'install).
- Le `test:e2e` ne doit pas être inclus dans `check`/`pre-commit` (coûteux, requiert Docker et navigateur) ; l'inclure dans la CI locale complète.

## 3. Script de CI locale (périmètre à trancher)

Proposition : `pnpm ci:local` (nom à valider) enchaîne `check` → `test` → préparation DB (`compose stop web api`, `up -d --wait db`) → `test:int` → `test:e2e`, arrêt au premier échec, résumé final en français, chaque étape chronométrée ; option `--sans-e2e` pour les itérations rapides. Logique de séquencement pure et testée dans `tools/lib/` (convention ADR 0003). Les suites d'intégration restent strictement séquentielles et exclusives de la stack e2e en cours si elle partage Postgres.

## 4. Risques

- Collision de ports (3000/5173 de dev ou de `deploy:local`, Postgres 5432 partagé avec d'autres projets) : ports e2e dédiés, `strictPort`, échec explicite plutôt qu'`reuseExistingServer` silencieux sur un autre serveur.
- Écrasement accidentel de `numee` ou `numee_test` : garde de nom `_e2e` et refus sinon.
- Flakiness : démarrage api/web (attentes sur `/health`), rate limit, cookies `Secure` si `BETTER_AUTH_URL` en https (garder http en e2e).
- Nouvelle dépendance lourde et réseau : taille des navigateurs, révision Playwright ≠ cache existant.
- Version Node/pnpm : `engine-strict` ; Playwright doit supporter Node 22 et TS 6 (`typescript ~6.0.3`) ; vérifier la compatibilité du paquet avec pnpm 12.
- Dérive entre proxy Vite (e2e) et nginx (prod) : couverte seulement par la sonde de `deploy:local`.
- Données de test fuyantes : e-mails uniques par test, base recréée.
- Aucun ADR ni test e2e existants : rédiger l'ADR (isolation, rate limit, navigateurs) avant le code.

## 5. Questions pour le plan

1. Validez-vous l'option A (processus hôte, base `numee_e2e`) avec option B reportée, ou la fidélité nginx/prod est-elle exigée dès ce premier incrément ?
2. Nom et périmètre du script de CI locale : `ci:local` ? Inclut-il `test:e2e` par défaut ? Faut-il aussi câbler un hook (pre-push) ou rester manuel ?
3. Le `pnpm test:e2e` doit-il démarrer lui-même Postgres (`up -d --wait db`, en arrêtant web/api conteneurisés) ou seulement vérifier qu'il tourne ?
4. Ports e2e par défaut (3100/5273) et noms de variables (`E2E_*`) ?
5. Limitation de débit : relever `AUTH_RATE_LIMIT_MAX` côté e2e et ne tester le 429 qu'en intégration, ou prévoir une seconde instance api dédiée ?
6. Premier parcours : seulement connexion (inscription préalable par l'API, formulaire de connexion, arrivée sur `HOME_PATH`, déconnexion), ou aussi garde de route (`/semaine` → `/connexion?retour=…`), inscription et erreur d'identifiants ? Audit axe (contraste réel) intégré dès maintenant (ADR 0006) ?
7. Création de l'utilisateur de test : via l'API `sign-up` (consomme le quota de débit, simple) ou SQL direct/seed (nécessite le hachage argon2 de Better Auth) ?
8. Navigateurs : Chromium seul ? Téléchargement manuel documenté ou automatisé par `tools/e2e.mjs` avec détection hors ligne ?
9. Build du web pour l'e2e : `vite preview` sur build (fidèle) ou `vite dev` (rapide) ?
10. Playwright : version cible, compatibilité vérifiée avec Node 22.22 / TS 6 / pnpm 12 ? Besoin d'un ADR 0009 (isolation e2e, `allowBuilds`, périmètre CI) : confirmé ?
11. Artefacts (traces, captures, rapport HTML) : où, et à ignorer dans `.gitignore`/`.prettierignore`/ESLint ?
