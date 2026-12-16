# Brief de contexte — numee-rgv.9 : UI d'authentification (inscription, connexion, déconnexion, routes protégées)

Branche : `feature/numee-rgv.9-ui-auth` · Epic : numee-rgv (Socle P0) · Dépend de rgv.6 (API auth, fait) et rgv.8 (web, fait) · Débloque : schémas métier (xt2.1, n0x.1, 1n7.1), réglages (1n7.6), doc vivante rgv.11. US-X3 (PRD).

## 1. Existant

**API (`apps/api/src/routes/auth.ts`, ADR 0007)** : Better Auth monté sous `/auth/*` (préfixe `/api` retiré par nginx et le proxy Vite). Liste blanche exacte, tout le reste répond 404 :

- `POST /auth/sign-up/email` (corps `signUpSchema` : `email`, `password` 8-128, `name` facultatif 1-100) ;
- `POST /auth/sign-in/email` (`signInSchema` : `email`, `password` non vide) ;
- `POST /auth/sign-out` → `{ success: true }` ;
- `GET /auth/get-session` → `{ user: { id, email, name? } }` ou le littéral JSON `null` (sans session).

Succès : `{ user: sessionUserSchema }` + `Set-Cookie` httpOnly (session 30 j, `autoSignIn: true` : l'inscription connecte). Erreurs au format `ApiError` `{ error, message }` (message déjà en français) :

- 400 `validation_error` (« Données invalides. ») ;
- 401 `invalid_credentials` (« E-mail ou mot de passe incorrect. ») ;
- 422 `sign_up_refused` (« Impossible de créer le compte avec ces informations. », générique, e-mail pris) ;
- 403 `forbidden` (origine refusée) ;
- 429 `too_many_requests` + en-tête `Retry-After` (5 requêtes / 60 s par IP sur sign-in et sign-up) ;
- 5xx `internal_error`.
  Le contrôle d'`Origin` est natif : les `fetch` same-origin d'un navigateur envoient `Origin` tout seuls (origine = `BETTER_AUTH_URL` ou `AUTH_TRUSTED_ORIGINS`). Le front ne le fixe jamais.

**`packages/shared`** : `signUpSchema`, `signInSchema` (e-mail trim + minuscules, messages Zod déjà en français), `sessionUserSchema` (`id`, `email`, `name` nullable optionnel), `PASSWORD_MIN/MAX`, `EMAIL_MAX`, `NAME_MAX`, `apiErrorSchema`. À réutiliser pour valider côté client (mêmes bornes que l'API).

**Web (`apps/web`, ADR 0006)** :

- `src/api/client.ts` : seulement `apiGet(path, schema)` (`/api${path}`, `credentials: 'same-origin'`, timeout 10 s, `ApiRequestError(message FR, status)`). **Pas de `apiPost`** ; `Retry-After` non exposé ; le corps `null` de get-session passera `readJson` mais exigera un schéma acceptant `null`.
- `src/app/router.tsx` : `appRoutes` = une racine `/` (`AppLayout`) avec enfants `aujourdhui`, `semaine`, `mois`, `annee`, `suivi`, `*` (404), index → `HOME_PATH` (`/aujourdhui`). Commentaire : « le layout racine accueillera la protection d'auth (rgv.9) ». `routes.ts` : `NAV_ROUTES`, `HOME_PATH`.
- `src/app/providers.tsx` : `QueryClient` (`retry: 1`, `refetchOnWindowFocus: false`), créé dans `Providers` ; `App` crée le routeur via `createBrowserRouter`.
- `src/layout/AppLayout.tsx` : sidebar + `<main>` + `RightPanel`, **suppose implicitement une session** (aucune donnée utilisateur aujourd'hui, mais c'est la coquille de l'app connectée). `Sidebar` contient `HealthStatus` (`useHealth`, `GET /api/health`, refetch 30 s) : sonde publique côté API, mais déplacée dans une page publique elle n'a pas de sens (pas de sidebar).
- `src/i18n/fr.ts` (`as const`, `t(key)`) : aucun texte d'auth ; clés `errors.*` génériques. Règles ESLint : `react/jsx-no-literals` (aucun texte dans le JSX), `aria-label/title/alt/placeholder` littéraux interdits, sélecteurs anti-couleur ; `color-scan.test.ts`, `eslint-colors.test.ts`, `contrast.test.ts` (paires de tokens), `a11y.test.tsx` (axe sur chaque route, `color-contrast` désactivé car non calculable en jsdom).
- Tokens (`theme/tokens.css`) : `canvas`, `surface`, `ink`, `ink-muted`, `border`, `accent`, `on-accent`, `accent-strong`, `accent-soft`, `focus`, rayons `card`/`control`, anneau de focus. Rouge/ambre/vert de charge **réservés à la charge** : ne pas les utiliser pour les erreurs de formulaire (voir §4).
- Tests : `src/test/render.tsx` (`renderApp(path)` : routeur mémoire sur `appRoutes`, `QueryClient` sans retry ; `mockHealthFetch`), `axe.ts` (`auditA11y`), `setup.ts`. `@testing-library/user-event` et `axe-core` déjà installés. **Tous les tests existants (a11y, layout, health) montent des pages protégées sans session** : ils casseront avec la garde tant que `fetch` ne simule pas une session.
- Hook `useDocumentTitle(pageTitle)`, `ComingSoonPage` (titre h1 via `titleKey`).

## 2. Fichiers à créer / modifier

Créer :

- `apps/web/src/api/auth.ts` : `useSession()` (`useQuery`, clé `['session']`, `apiGet('/auth/get-session', schéma user|null)`), `useSignIn()`, `useSignUp()`, `useSignOut()` (`useMutation`). Schémas de réponse dans `packages/shared` si absents (`sessionResponseSchema = { user } `, `signOutResponseSchema`, nullable pour get-session).
- `apps/web/src/api/client.ts` : ajouter `apiPost(path, body, schema)` (JSON, `credentials: 'same-origin'`, même gestion d'erreur que `apiGet`) ; factoriser le code commun ; exposer le statut et `retryAfterSeconds` (lu de `Retry-After`) sur `ApiRequestError` pour le 429 et le code `error` pour distinguer `invalid_credentials` / `sign_up_refused` / `too_many_requests`.
- `apps/web/src/components/ui/` : `Field` (label lié, aide, erreur, `aria-invalid`, `aria-describedby`), `Button` (variantes primaire/secondaire, état `disabled`/`aria-busy`), éventuellement `FormError` (région `role="alert"`). Tailwind + tokens uniquement.
- `apps/web/src/pages/auth/` : `LoginPage`, `SignUpPage` (+ layout public `AuthLayout` : carte centrée sur `canvas`, titre h1, lien d'évitement, sans sidebar).
- `apps/web/src/app/RequireAuth.tsx` (garde), éventuellement `RedirectIfAuthenticated` pour `/connexion` et `/inscription`.
- Bouton « Se déconnecter » (zone basse de la `Sidebar`, avec e-mail/nom de l'utilisateur) : `src/layout/UserMenu.tsx`.
- Tests : `api/auth.test.tsx`, `pages/auth/*.test.tsx`, `app/RequireAuth.test.tsx`, `api/client.test.ts` (POST), cas axe pour `/connexion` et `/inscription` dans `a11y.test.tsx`.

Modifier :

- `router.tsx` : routes publiques `/connexion` et `/inscription` (sous `AuthLayout`), routes de l'app sous `RequireAuth` → `AppLayout`. Déplacer `/connexion` et `/inscription` dans une table de chemins (`routes.ts` : `LOGIN_PATH`, `SIGN_UP_PATH`).
- `src/i18n/fr.ts` : bloc `auth.*` (titres, libellés, aides sur la longueur du mot de passe, boutons, liens croisés, déconnexion, état « chargement de la session », erreurs 401/422/429/réseau avec délai) ; `a11y` si besoin.
- `src/test/render.tsx` : helper `mockApiFetch` routant par URL (`/api/health`, `/api/auth/get-session`…) pour simuler session ou absence de session ; adapter les tests existants.
- `Providers`/`App` : rien de structurel ; le `QueryClient` reste unique (invalidation de la session partagée). Aucune nouvelle dépendance.

## 3. Contraintes

- **Client d'auth du web via `apiGet`/`apiPost`** sur `/api/auth/*` (même origine, `credentials: 'same-origin'`). Pas de `better-auth/react` : nouvelle dépendance lourde, contourne la validation Zod et les messages FR de l'API. Pas d'en-tête `Origin` forgé : le navigateur le gère.
- **État de session = requête TanStack** `['session']` (`get-session`, schéma qui accepte `null`). Source unique de vérité ; pas de contexte ni de stockage local. Pas de retry sur 401 ; `staleTime` raisonnable, pas de refetch au focus (déjà désactivé).
- **Garde de routes React Router** : élément de route `RequireAuth` rendant `Outlet` si connecté, `Navigate` vers `/connexion` sinon ; pendant le chargement, état d'attente accessible (`role="status"`), jamais un flash de contenu protégé. Si la requête de session échoue (réseau/5xx), message d'erreur + réessai, **pas** de redirection vers la connexion (ne pas confondre erreur et « non connecté »).
- **Redirection avec retour** : à la redirection, conserver la destination (`state: { from }` ou paramètre `?retour=`) ; après connexion/inscription, y retourner. Valider la cible : chemin interne uniquement (commence par `/`, pas `//`, pas de schéma), sinon `HOME_PATH` (anti open-redirect).
- **Connexion/inscription** : après succès, `setQueryData(['session'], user)` (ou invalidation) puis navigation. Inscription : `autoSignIn` côté API, donc connexion immédiate.
- **Déconnexion** : `POST /auth/sign-out` puis purge du cache (`queryClient.clear()` ou `removeQueries`, au minimum tout ce qui dépend de l'utilisateur) et `session` mise à `null`, puis redirection vers `/connexion`. Aucune donnée d'un utilisateur ne doit survivre à la déconnexion (multi-utilisateur) ; en cas d'échec réseau, message d'erreur et état inchangé.
- **Formulaires accessibles** : `<form>` natif, `<label>` explicite, `type="email"`/`autocomplete="email"`, `autocomplete="current-password"` (connexion) / `"new-password"` (inscription), bouton afficher/masquer le mot de passe facultatif (si ajouté : `aria-pressed`, libellé FR). Erreurs de champ liées par `aria-describedby` + `aria-invalid`, résumé ou focus sur le premier champ en erreur à la soumission, erreur serveur dans `role="alert"`, jamais la couleur seule. Validation côté client avec `signInSchema`/`signUpSchema` (messages déjà FR, mêmes bornes), mais l'API reste l'autorité. Un seul `h1` par page, `useDocumentTitle`, navigation clavier complète, soumission par Entrée, double soumission bloquée pendant la requête.
- **Messages d'erreur** : afficher le `message` renvoyé par l'API (FR) ; 429 : compléter par le délai issu de `Retry-After` si présent (texte dans `fr.ts`) ; 422 : message générique sans révéler que l'e-mail existe (ne jamais « e-mail déjà utilisé »). Ne pas pré-remplir/indiquer l'existence du compte.
- **Textes** : tout dans `fr.ts` (règles `jsx-no-literals` et attributs littéraux). **Aucune couleur en dur** : tokens uniquement. Les erreurs utilisent `ink` + bordure/icône/texte explicite (pas de rouge : réservé à la charge, ADR 0006) ; si un token « erreur » est jugé indispensable, l'ajouter à `tokens.css` avec test de contraste AA, après décision à documenter (ADR si structurant).
- **`Field`/`Button` réutilisables**, génériques (props typées, pas de logique métier), anneau de focus via les tokens existants, contraste AA, cible tactile confortable.
- **Tests** : Vitest + RTL + `user-event` (saisie, soumission, erreurs 401/422/429/réseau, double clic, retour après connexion, déconnexion qui purge le cache), garde (redirection avec retour, état de chargement, erreur de session sans redirection), axe sur `/connexion` et `/inscription` (y compris avec erreurs affichées). Réseau mocké par `fetch`, aucun appel réel.
- **Dépendances** : aucune nouvelle (React Router, TanStack Query, Zod via `@numee/shared`, user-event et axe déjà présents). Pas de bibliothèque de formulaire (react-hook-form) : deux formulaires de 2-3 champs ; si besoin, un petit hook local, à justifier.
- Règles métier dans `packages/domain` uniquement : ici aucune ; la validation de forme vient de `@numee/shared`. L'API lit l'utilisateur dans la session ; le front n'envoie jamais de `user_id`.

## 4. Points d'attention

- **Layout et session** : `AppLayout` ne lit pas de session mais est l'enveloppe de l'app connectée : à placer **sous** `RequireAuth`. Les pages publiques ont leur propre `AuthLayout` (pas de sidebar ni de `RightPanel`). La garde rend le layout seulement une fois la session confirmée (sinon `Sidebar` déclencherait `/api/health` pour rien).
- **`HealthStatus`** : reste dans la sidebar (app connectée). Décider si l'écran de connexion affiche un indicateur d'indisponibilité du serveur : par défaut non, l'erreur réseau d'un envoi suffit. Ses tests (`HealthStatus.test.tsx`, `layout.test.tsx`) doivent simuler une session.
- **Routes publiques vs protégées** : publiques = `/connexion`, `/inscription` ; tout le reste protégé, **y compris le 404 `*`** (un visiteur anonyme est renvoyé vers la connexion, on ne révèle pas la carte des routes). Un utilisateur déjà connecté qui visite `/connexion` ou `/inscription` est redirigé vers `HOME_PATH` ou la cible de retour.
- **Expiration de session en cours d'usage** : une réponse 401 d'une requête métier future devra renvoyer vers la connexion ; hors périmètre de rgv.9 (aucune route métier). Prévoir seulement un point d'extension (par ex. `apiGet`/`apiPost` exposent `status`), à noter dans la doc vivante.
- **`Retry-After`** : lire l'en-tête en secondes (ou date HTTP) de façon défensive ; absent ou invalide → message générique du 429.
- **Cookie `Secure`/HTTP local** et limitation de débit (5 req/60 s) : les tests manuels répétés en dev peuvent déclencher le 429 ; c'est le comportement attendu.
- **Énumération d'e-mails** (ADR 0007 §14, `a-confirmer`) : l'UI ne doit pas aggraver (message générique du 422, pas de message distinct côté client).
- **Pas de reset/oubli de mot de passe, pas de vérification d'e-mail** (hors PRD v1) : ne pas ajouter de lien « mot de passe oublié ».
- **Redirection serveur-first-load** : aucun SSR ; un rechargement sur une URL protégée passe par l'état de chargement de la session, puis redirection avec retour.
- **Tests existants** à adapter (a11y, layout, health, render) pour passer sous la garde ; ne rien désactiver, simuler une session via le helper `fetch`.
- **E2E Playwright** : **renvoyé à rgv.10** (CI locale + Playwright, parcours inscription → déconnexion → connexion, isolation de session). Rgv.9 se limite aux tests unitaires/composants (RTL + axe).
- Documentation vivante de l'incrément : `docs/increments/numee-rgv.9-ui-auth/index.html` (skill `living-doc`) ; un ADR n'est nécessaire que si un token « erreur » ou une dépendance est ajouté.
