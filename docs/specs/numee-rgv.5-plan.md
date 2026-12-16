# Plan technique — numee-rgv.5 : API Fastify, /health, repositories filtrés par user_id

Branche `feature/numee-rgv.5-api-fastify-health`. Décisions : ADR 0005. Chaque étape = un commit gitmoji, `Refs: numee-rgv.5`, `pnpm check` vert avant commit, aucun `--no-verify`.

## Décision de cohérence du préfixe

L'API sert `/health` et `/me/settings` **sans préfixe** ; le proxy nginx ajoute `/api` côté navigateur et le retire avant l'API (rewrite existant). `deploy:local` appelle `/health` en direct. Les CA sont lus sur l'API nue (via `app.inject`). Ni nginx ni `deploy-local.mjs` ne changent.

## Étapes

1. **📝 docs(adr)** : ADR 0005 + ce plan. Fichiers : `docs/adr/0005-*.md`, `docs/specs/numee-rgv.5-plan.md`.
2. **✨ feat(shared)** : Zod 4 dans `packages/shared`, `main`/`exports`, scripts `test`. Fichiers : `package.json`, `src/index.ts`, `src/health.ts` (réponse /health), `src/errors.ts` (erreur uniforme, 400 avec champs), `src/settings.ts` (sortie `user_settings`, entrée de mise à jour sans `user_id`, `.strict()`), tests Vitest + `vitest.config.ts`. Domaine : `DEFAULT_USER_SETTINGS` reste dans `packages/domain`.
3. **✨ feat(db)** : export `type Database` si absent ; sous-chemin `@numee/db/testing` (`package.json` exports, `src/testing.ts` regroupant `testDatabaseUrl`, `assertTestDatabase`, `createTestDb`, `cleanData`, global-setup) ; les tests db existants importent depuis ce module (déplacement de `test/helpers.ts`), `pnpm --filter @numee/db test test:int` vert.
4. **🏗️ build(api)** : `apps/api/package.json` (deps `fastify`, `@numee/{db,shared}`, devDeps `tsx`, `vitest`, `@types/node`, scripts `dev`, `start`, `build`, `test`, `test:int`, `typecheck`), `vitest.config.ts`, `vitest.int.config.ts` (globalSetup db, `fileParallelism: false`), `.env.example` (`API_HOST`, `API_PORT`), racine : `test` inclut `apps/*`, `test:int` = db puis api séquentiel. Lockfile mis à jour.
5. **✨ feat(api)** : socle sans routes. `messages.ts`, `env.ts` (Zod, `DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.`, `API_PORT` défaut 3000, `API_HOST` défaut 0.0.0.0), `zod.ts` (validator/serializer compilers), `errors.ts` (error handler : 400/401/404/500, journal de l'erreur réelle, redaction des en-têtes d'auth), tests unitaires.
6. **✨ feat(api)** : session et repositories. `session.ts` (`SessionUser`, `SessionResolver`, `requireUser`, résolveur par défaut = `null`), `repositories/{index,user-settings}.ts` (`get`, `update`/`upsert`, `delete`, tout filtré par `id` et `user_id`, `user_id` forcé à la création), règle ESLint `no-restricted-imports` pour `routes/`, tests unitaires (requireUser, repository avec base simulée).
7. **✨ feat(api)** : `app.ts` `buildApp({ db, resolveSession, logger? })`, `routes/health.ts` (SELECT 1, délai 2 s, 200/503, sans fuite), `routes/me-settings.ts` (GET, et PATCH/DELETE minimaux pour prouver 404/isolation), `server.ts` (env, `createDb`, listen, arrêt propre). Tests `inject` avec base simulée.
8. **✅ test(api)** : intégration Postgres : /health 200, 503 (pool fermé), isolation HTTP et repository à deux utilisateurs, `user_id` forgé corps/params/en-tête/query, 404 sur ligne d'autrui, imposition du `user_id` à la création, test de structure des méthodes de repository, 500 sans détail, arrêt propre.
9. **🐛 fix(docker)** (numee-cin) : `api.Dockerfile` et `web.Dockerfile` copient tous les `package.json` workspace ; retrait du commentaire « Non vérifié » côté api ; corepack/`USER node` vérifié ; `healthcheck` du service `api` dans `docker-compose.yml`. Vérification : `pnpm deploy:local` (Docker requis).
10. **📝 docs(docs)** : doc vivante `docs/increments/numee-rgv.5-api-fastify-health/index.html`, index et architecture mis à jour, note beads, fermeture de numee-cin si le build api passe.

## CA -> étape -> vérification

| CA  | Étape | Vérification                                                                                                                                                        |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1 | 7, 8  | test int : `inject GET /health` sur base migrée -> 200 `{status:'ok',database:'up'}`, sans session                                                                  |
| CA2 | 7, 8  | test int/unitaire : pool fermé ou base simulée en échec -> 503 `{status:'error',database:'down'}`, corps sans message `pg`, app encore répondante ; délai 2 s testé |
| CA3 | 5, 7  | test : corps/param invalide sur PATCH `/me/settings` -> 400 « Données invalides. » + champs ; repository espionné, 0 appel                                          |
| CA4 | 6, 7  | test : sans session -> 401 « Authentification requise. », repository non appelé                                                                                     |
| CA5 | 6, 8  | test int : `user_id` dans corps (rejeté 400 `.strict()`), params, query, en-tête `x-user-id` (ignoré) -> données du seul utilisateur courant                        |
| CA6 | 6, 8  | test int réel : deux utilisateurs, lecture/modif/suppression isolées ; id d'autrui -> 404                                                                           |
| CA7 | 6, 8  | test int : création avec `user_id` étranger -> `user_id` courant imposé ; test de structure : aucune méthode ne prend `userId`, toutes filtrent                     |
| CA8 | 5, 8  | test : route qui lève une erreur -> 500 « Une erreur est survenue. » sans détail ; log pino capturé                                                                 |

## Risques

- Base `numee_test` partagée entre db et api : exécution séquentielle uniquement, garde `_test` unique via `@numee/db/testing`.
- `@numee/*` en TS source : `tsx`/Vitest OK ; `tsc --noEmit` doit résoudre les imports `.js` (config Bundler déjà en place).
- Docker : build non vérifiable sans démon ; corepack sous `USER node` (cache) et `drizzle/` copié pour `db:migrate`. Si `deploy:local` n'est pas exécutable ici, le noter explicitement dans beads, numee-cin reste ouvert.
- Zod 4 vs Fastify : sérialiseur maison doit gérer les erreurs de sortie (500 sans fuite).
- `/health` vérifie la connexion, pas les migrations (volontaire).
- Better Auth (rgv.6) peut vouloir `name` obligatoire et d'autres tables : hors périmètre, `SessionUser` minimal.
- `dev` racine reste « base seule » (`tools/dev.mjs`) ; lancer l'API via `pnpm --filter @numee/api dev`, noté dans la doc.
