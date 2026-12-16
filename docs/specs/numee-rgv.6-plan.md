# Plan technique — numee-rgv.6 : Authentification Better Auth

Réfs : spec `numee-rgv.6.md`, brief `numee-rgv.6-brief.md`, ADR 0007 (nouveau), ADR 0004, 0005. Branche `feature/numee-rgv.6-auth-better-auth`.

## Décisions imposées (orchestrateur)

Mot de passe 8-128 sans composition ; rate limit **activé** sur `/auth` (configurable) ; `name` facultatif (repli : partie locale de l'e-mail) ; tables `session`/`account`/`verification` (singulier), `users` via `modelName` ; `GET /auth/get-session` suffit ; seed sans identifiants (ADR 0007 §13). Chaque commit se termine par `Refs: numee-rgv.6` puis l'attribution Claude.

## Étapes (un commit chacune, en-têtes <= 72 car.)

1. `📝 docs(docs): ADR 0007 et plan technique de l'auth`. Fichiers : `docs/adr/0007-auth-better-auth.md`, ce plan.
2. `⬆ deps(api): ajouter better-auth et @node-rs/argon2`. `apps/api/package.json`, `pnpm-lock.yaml`. Vérifier : une seule copie de `drizzle-orm` (`pnpm why drizzle-orm`), pas d'`allowBuilds`.
3. `✨ feat(shared): schémas Zod d'inscription et de connexion`. `packages/shared/src/auth.ts` (+ export, test) : bornes `PASSWORD_MIN=8`, `PASSWORD_MAX=128`, `EMAIL_MAX=254`, `NAME_MAX=100` ; `signUpSchema` (e-mail trim + minuscules, nom facultatif), `signInSchema`, `sessionUserSchema`. Messages FR.
4. `🗃 db(db): tables session, account et verification`. `packages/db/src/schema/auth.ts`, `schema/index.ts`, migration drizzle-kit `0002_*` + migration SQL custom des triggers `set_updated_at` (`0003_auth_updated_at_triggers.sql`) ; `testing.ts` : `cleanData` vide `session`, `account`, `verification`, `user_settings` puis `users`. Test de structure : `verification` en liste blanche sans `user_id` ; tests cascade/index (`session.token` unique, index `user_id`). Exporter `generateId` si besoin. (Tâche `db` : jamais en parallèle d'une autre.)
5. `✨ feat(api): variables d'environnement d'authentification`. `env.ts` (`BETTER_AUTH_SECRET` >= 32 car., refus `change-me-*` en production, `BETTER_AUTH_URL` URL sans chemin, `AUTH_TRUSTED_ORIGINS`, `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_S`, `NODE_ENV`), `messages.ts`, `env.test.ts`, `.env.example`, `docker-compose.yml`.
6. `🔒 security(api): hachage argon2id des mots de passe`. `apps/api/src/auth/password.ts` (`hashPassword`, `verifyPassword`, hash factice pour égaliser le temps) + tests unitaires (préfixe `$argon2id$`, sels distincts, vrai/faux).
7. `✨ feat(api): fabrique Better Auth et résolveur de session`. `apps/api/src/auth/auth.ts` (`createAuth`), `resolve-session.ts` (`createSessionResolver`), hook `user.create.after` pour `user_settings` (transaction, repli par suppression), repli du nom, cookie/`Secure` déduit, `trustedOrigins`, rate limit (`ipAddressHeaders: ['x-real-ip']`), `generateId`. Tests unitaires du résolveur (faux `auth`).
8. `✨ feat(api): montage des routes /auth sous Fastify`. `apps/api/src/routes/auth.ts` (plugin encapsulé, parseur buffer, `Request`/`Response`, `getSetCookie`, validation Zod avant délégation, normalisation des erreurs FR via table `code -> message`), `app.ts` (`auth?` injectable, `redact` pino), `server.ts` (`resolveSession = createSessionResolver(auth)`).
9. `✅ test(api): tests d'intégration de l'authentification`. `apps/api/test/auth.int.test.ts` + `helpers.ts` (client avec jar de cookies, helpers inscription/connexion réels). Voir tableau.
10. `🐳 docker(api): X-Real-IP posé par nginx et Vite`. `docker/nginx.conf.template` (`proxy_set_header X-Real-IP $remote_addr;`), `apps/web/src/dev/proxy.ts` ; test du proxy si existant. Vérifier `deploy:local` (binaire argon2 `linux-*-gnu`, API démarre).
11. `📝 docs(docs): documenter l'authentification`. Mise à jour `docs/architecture/index.html` et ADR si les choix de l'étape 7 divergent (transaction vs repli) ; l'incrément `docs/increments/numee-rgv.6-auth-better-auth/` est produit par `/task-wrap`.

Lint, typecheck et `pnpm test` / `pnpm test:int` verts avant chaque commit concerné ; jamais `--no-verify`.

## Routes

`POST /auth/sign-up/email`, `POST /auth/sign-in/email`, `POST /auth/sign-out`, `GET /auth/get-session` (publiques, Better Auth). Protégées existantes inchangées (`/me/settings`). Vues par le navigateur sous `/api/auth/*`.

## CA -> étape -> vérification

| CA                      | Étape       | Vérification                                                                                                                                                                                 |
| ----------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1 inscription         | 7, 8, 9     | int : 200, `Set-Cookie`, corps sans `password`/hash, ligne `users` e-mail en minuscules                                                                                                      |
| CA2 réglages par défaut | 7, 9        | int : `GET /me/settings` 200 après inscription ; hook forcé en échec -> aucun `users` ni `account`                                                                                           |
| CA3 hash argon2         | 6, 9        | unit : préfixe `$argon2id$` ; int : `account.password` commence par `$argon2id$`, mot de passe absent des réponses et des journaux capturés                                                  |
| CA4 connexion           | 7, 8, 9     | int : ligne `session`, cookie httpOnly + `SameSite=Lax` (+ `Secure` si https), `/me/settings` 200                                                                                            |
| CA5 erreurs génériques  | 6, 8, 9     | int : e-mail inconnu et mauvais mot de passe -> 401, même message ; unit : `verify` factice exécuté                                                                                          |
| CA6 refus sans fuite    | 3, 8, 9     | int : doublon (casse différente, concurrent via `Promise.all`) -> message générique, aucune session ; entrée invalide -> 400 « Données invalides. » + champs                                 |
| CA7 déconnexion / 401   | 7, 8, 9     | int : sign-out supprime la ligne, cookie effacé, rejeu -> 401 ; sans cookie, falsifié, session expirée (date reculée en base) -> 401                                                         |
| CA8 isolation           | 7, 9        | int : A et B avec vraies sessions, `user_id` d'autrui dans corps/URL/en-tête ignoré ; cascade de suppression                                                                                 |
| Transverses             | 4, 5, 8, 10 | structure DB ; env ; rate limit 429 + `Retry-After` en français puis retour à la normale (fenêtre réduite) ; origine non fiable refusée ; `X-Real-IP` forgé par le client non pris en compte |

## Risques

- **Atomicité du hook** : l'adaptateur peut ne pas englober `after` dans la transaction. Parade : suppression compensatoire + test d'échec forcé ; consigner le résultat dans l'ADR.
- **Corps et parseur** : le parseur `buffer` doit rester limité au plugin `/auth` ; test que `/me/settings` valide toujours son JSON.
- **Set-Cookie multiples** et en-têtes `Content-Length`/`Transfer-Encoding` à ne pas recopier tels quels.
- **Origine** : `inject` sans `Origin` vs requêtes avec cookie ; tests avec et sans `Origin`, origine étrangère refusée.
- **Rate limit** : IP absente en `inject` ; fournir `x-real-ip` dans les tests ; compteur mémoire à réinitialiser entre tests (instance `auth` par test).
- **Types strict TS** (`exactOptionalPropertyTypes`) avec l'adaptateur Drizzle : pas de `any`.
- **Docker/ARM** : optionnel `@node-rs/argon2` de la bonne plateforme ; vérifié à l'étape 10.
- **Codes d'erreur Better Auth** : le mapping dépend de la version ; test d'exhaustivité sur les codes utilisés.
- **Secret** : valeur d'exemple de `.env.example` factice, refusée en production.
