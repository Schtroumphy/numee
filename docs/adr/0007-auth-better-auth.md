# ADR 0007 — Authentification : Better Auth sur Drizzle, argon2, montage Fastify

- **Statut** : accepté
- **Date** : 2026-12-16
- **Tâche** : numee-rgv.6

## Contexte

PRD §8 impose Better Auth et §7 des mots de passe hachés en argon2, un cookie httpOnly et l'isolation par `user_id`. ADR 0004 a fait de `users` la table Better Auth ; ADR 0005 a laissé un `resolveSession` injectable (défaut : toujours non authentifié) et prévu la création de `user_settings` à l'inscription. L'API est sans préfixe : nginx et Vite retirent `/api` (ADR 0005 §5). Better Auth utilise scrypt par défaut et expose un handler Web (`Request` -> `Response`), pas un plugin Fastify.

## Décision

1. **Better Auth 1.7 + adaptateur Drizzle (`provider: 'pg'`)** sur le schéma existant. `user.modelName = 'users'` (table existante) ; tables ajoutées au singulier standard Better Auth : `session`, `account`, `verification` (drizzle-kit, pas la CLI Better Auth). Les champs se mappent aux propriétés TypeScript Drizzle. Ids : `advanced.database.generateId` = `generateId()` de `@numee/db` (uuid v7, ADR 0004 §1). Transactions de l'adaptateur activées.
2. **Hasher `@node-rs/argon2`** (argon2id, 19 Mio, 2 itérations, parallélisme 1) branché via `emailAndPassword.password.{hash,verify}`. Binaire livré en dépendances optionnelles par plateforme, sans script postinstall (donc pas d'`allowBuilds`), compatible `node:22-slim`. `argon2` (node-gyp) écarté. À la connexion d'un e-mail inconnu, Better Auth rappelle déjà `hash` (argon2id) sur le mot de passe saisi avant de répondre 401 : le temps est égalisé sans vérification factice supplémentaire (vérifié dans `sign-in.mjs` de la version 1.7.30).
3. **`basePath: '/auth'`**, `baseURL` = `BETTER_AUTH_URL` (origine publique, sans chemin) : l'API voit `/auth/*` car le proxy retire `/api`. Le client de rgv.9 ciblera `${origin}/api/auth`.
4. **Montage Fastify** : un plugin encapsulé `registerAuthRoutes` enregistre `ALL /auth/*`. Il remplace le parseur JSON par un parseur `buffer` (sous-arbre `/auth` uniquement, `/me/*` intact), reconstruit un `Request` Web (URL `baseURL` + `request.url`, en-têtes, corps brut), appelle `auth.handler`, puis écrit statut, en-têtes et corps dans `reply`. Les `Set-Cookie` sont recopiés un par un via `headers.getSetCookie()` (jamais fusionnés). Avant délégation, `signUpSchema`/`signInSchema` (`packages/shared`) valident le corps : 400 « Données invalides. » au format ADR 0005. Les erreurs Better Auth sont normalisées vers `{ error, message, details? }` par une table `code -> message FR` centralisée dans `messages.ts` ; connexion : « E-mail ou mot de passe incorrect. » unique, inscription refusée : « Impossible de créer le compte avec ces informations. » (aucune confirmation d'existence).
5. **`createSessionResolver(auth)`** (`auth.api.getSession({ headers })` -> `{ id }` ou `null`) est le `resolveSession` passé à `buildApp` par `server.ts`. `createRequireUser` et les routes existantes ne changent pas ; les tests existants gardent leur faux résolveur. `GET /auth/get-session` suffit : pas de route `/me`.
6. **`user_settings` : tout ou rien par compensation** (vérifié en réel). Better Auth exécute `databaseHooks.user.create.after` **après** la validation de la transaction d'inscription (`queueAfterTransactionHook`) : l'insertion des réglages ne peut donc pas partager cette transaction, et les hooks `before` ne peuvent pas l'y faire (la ligne `users` n'est pas encore insérée, clé étrangère). Le hook insère `user_settings` (défauts de colonnes issus du domaine) ; s'il échoue, il **supprime l'utilisateur** (la cascade emporte compte, session, réglages) puis relance l'erreur : la réponse est une erreur sans cookie et l'e-mail reste réutilisable. Test d'intégration avec un trigger SQL qui fait échouer l'insertion : aucune ligne `users`/`account`/`session`/`user_settings`, puis inscription possible après réparation. Limite assumée : un arrêt brutal du processus entre la validation et le hook laisserait un utilisateur sans réglages (rattrapable par `upsert` côté repository). Seule insertion avec un `user_id` hors session, justifiée : aucune session n'existe encore.
7. **Tables d'auth** : `session` et `account` portent `user_id` NOT NULL, indexé, FK en cascade. **Exception documentée : `verification` n'a pas de `user_id`** (table technique, non métier, jetons identifiés par `identifier`) ; liste blanche explicite dans le test de structure. Triggers `set_updated_at` ajoutés (migration SQL). `cleanData` vide `session`, `account`, `verification` avant `users`.
8. **Politique** : mot de passe 8 à 128 caractères sans règle de composition (bornes dans `packages/shared`, source unique) ; `name` facultatif côté API, repli sur la partie locale de l'e-mail (colonne laissée nullable) ; e-mail normalisé en minuscules ; sans vérification d'e-mail (`requireEmailVerification: false`, `autoSignIn: true`) ; session de 30 jours, renouvellement quotidien, `cookieCache` désactivé (révocation immédiate).
9. **Cookie** : httpOnly, `SameSite=Lax`, `Secure` déduit (`BETTER_AUTH_URL` en https, jamais un drapeau libre).
10. **CSRF / origines** : contrôle d'`Origin` natif conservé ; origines autorisées = origine de `BETTER_AUTH_URL` + `AUTH_TRUSTED_ORIGINS` (liste séparée par des virgules, validée par Zod). `disableCSRFCheck` n'est jamais utilisé et `disableOriginCheck: false` est posé explicitement : sinon Better Auth coupe le contrôle quand `NODE_ENV=test` (constaté en test d'intégration).
11. **Limitation de débit activée** (tâche sécurité) : stockage mémoire (processus unique), règles sur `/sign-in/*` et `/sign-up/*` (5 requêtes / 60 s par IP), réponse 429 + `Retry-After` en français. Valeurs réglables par `AUTH_RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_WINDOW_S` pour les tests. L'IP vient d'**`X-Real-IP` posé par nginx** (`$remote_addr`, écrase toute valeur du client) ; Better Auth est configuré sur cet unique en-tête (`ipAddressHeaders: ['x-real-ip']`) et Fastify `trustProxy` n'est pas activé pour l'inférer autrement. Vite dev pose le même en-tête.
12. **Environnement** : `BETTER_AUTH_SECRET` (>= 32 caractères, valeurs `change-me-*` refusées en production, arrêt au démarrage avec message français), `BETTER_AUTH_URL`, `AUTH_TRUSTED_ORIGINS`, réglages de débit : dans `env.ts`, `.env.example` et `docker-compose.yml`. Journaux pino : `redact` sur cookie, set-cookie, authorization.
13. **Seed** : le compte de démo reste sans identifiants. Ajouter un mot de passe de démo imposerait `@node-rs/argon2` dans `packages/db` et une branche `account` supplémentaire pour un gain nul (l'inscription fonctionne dès rgv.9) ; refusé.

## Alternatives écartées

- Hasher scrypt par défaut : contredit PRD §7. `argon2` natif : build node-gyp et friction `allowBuilds`.
- `@fastify/cors` / `@fastify/cookie` : inutiles (même origine via proxy, cookies gérés par l'objet `Response`).
- Rate limiting en base (table `rate_limit`) ou lecture de `X-Forwarded-For` : table superflue, en-tête falsifiable par préfixe client.
- Route `/me` : redondante avec `GET /auth/get-session`.
- Noms de tables pluriels pour `session`/`account` : écart inutile avec le standard Better Auth (seul `users` fait exception, déjà existant).

## Conséquences

- Deux dépendances runtime dans `apps/api` : `better-auth` et `@node-rs/argon2` ; `drizzle-orm` doit rester dédupliqué.
- Messages d'erreur d'auth dupliqués côté API (français) : à relire si Better Auth change ses codes (test de mapping).
- Rate limit mémoire : réinitialisé au redémarrage, non partagé entre instances (acceptable en usage local ; à revoir si multi-instances).
- nginx doit poser `X-Real-IP` ; tout autre proxy devant l'API devra faire de même.
- Pas de réinitialisation de mot de passe ni de vérification d'e-mail en v1 (hors PRD).
- Toute nouvelle table liée à un compte doit rejoindre `cleanData` et le test de structure.
