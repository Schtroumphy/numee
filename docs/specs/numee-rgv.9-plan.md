# Plan technique — numee-rgv.9 : UI d'authentification

Branche `feature/numee-rgv.9-ui-auth` · ADR : `docs/adr/0008-ui-auth-web.md` · Spec : `numee-rgv.9.md` · Brief : `numee-rgv.9-brief.md`. Aucune nouvelle dépendance. Aucune règle métier (rien dans `packages/domain`). Pas d'E2E (rgv.10).

## Décision imposée : token d'erreur (label `a-confirmer`)

Conflit spec (token dédié) / brief (`ink` sans rouge) tranché : tokens `--color-error: #5b2a86` et `--color-error-bg: #ece4f8`, teinte violette (~272°, écart >= 94° de toute teinte de charge ; la prune ~323° d'origine n'était qu'à 43° du rouge, corrigé en phase C). Ratios WCAG calculés : error/error-bg 8,03:1 ; error/surface 9,90:1 ; error/canvas 8,94:1 (seuil 4,5:1). Ajoutés aux paires de `contrast.test.ts`. Erreur jamais portée par la couleur seule (icône + texte + bordure épaisse, `role="alert"`). Le garde-fou « rouge/ambre/vert réservés à la charge » reste vert et est étendu (pas assoupli) aux nouveaux dossiers. Palette à confirmer avec la maquette.

## Étapes (un commit chacune, gitmoji + `Refs: numee-rgv.9`, en-tête ≤ 72 car.)

1. `✨ feat(shared): schémas de réponse de session et de déconnexion` — `packages/shared/src/auth.ts` (+ export index, tests `auth.test.ts`) : `sessionResponseSchema` (`{user}`), `sessionOrNullSchema` (accepte `null`), `signOutResponseSchema`.
2. `✨ feat(web): token d'erreur prune et paires de contraste` — `theme/tokens.css` (`--color-error`, `--color-error-bg`), `contrast.test.ts` (paires + test de distance de teinte vs `load-high` ≥ 60°), `contrast.ts` si utilitaire de teinte nécessaire (fonction pure testée).
3. `✨ feat(web): apiPost et métadonnées d'erreur du client API` — `api/client.ts` (factorisation, `apiPost`, `code`, `retryAfterSeconds` défensif), `api/client.test.ts` (POST, 401/422/429 avec/sans `Retry-After` secondes et date, JSON invalide, réseau, timeout).
4. `✨ feat(web): textes FR de l'authentification` — `i18n/fr.ts` (`auth.*` : titres, libellés, validation, erreurs, chargement, déconnexion, afficher/masquer, liens croisés ; `errors.generic`), `fr.test.ts` si besoin.
5. `✨ feat(web): requête de session et mutations d'auth` — `api/auth.ts` (`useSession`, `useSignIn`, `useSignUp`, `useSignOut`, clé `['session']`), `api/auth-errors.ts` (`authErrorMessage`), `app/return-path.ts` (`safeReturnPath`), `routes.ts` (`LOGIN_PATH`, `SIGN_UP_PATH`, `RETURN_PARAM`), tests `auth.test.tsx`, `auth-errors.test.ts`, `return-path.test.ts` (cas hostiles).
6. `✅ test(web): helper mockApiFetch et session simulée` — `test/render.tsx` (`mockApiFetch`, `renderApp(path, { session })`), adaptation de `a11y.test.tsx`, `layout.test.tsx`, `HealthStatus.test.tsx`, `health.test.tsx`. Aucun test désactivé. (Avant la garde : les tests restent verts avec session simulée.)
7. `✨ feat(web): composants Field, Button et FormError` — `components/ui/{Field,Button,FormError}.tsx` + tests (label lié, `aria-invalid`/`aria-describedby`, bascule mot de passe `aria-pressed`, `aria-busy`, clavier).
8. `✨ feat(web): gardes RequireAuth et RedirectIfAuthenticated` — `app/RequireAuth.tsx`, `app/RedirectIfAuthenticated.tsx`, `router.tsx` (publiques sous `AuthLayout`, protégées sous `RequireAuth` → `AppLayout`, `*` protégé), `layout/AuthLayout.tsx`, tests `RequireAuth.test.tsx` (redirection avec `?retour=`, chargement sans flash, erreur sans redirection + « Réessayer », rechargement avec session).
9. `✨ feat(web): pages de connexion et d'inscription` — `pages/auth/{LoginPage,SignUpPage}.tsx`, hook local `pages/auth/useAuthForm.ts` (validation par code d'issue Zod → textes `fr.ts`, focus premier champ en erreur, anti double envoi, mot de passe vidé sur erreur API, e-mail conservé), `useDocumentTitle`, tests `LoginPage.test.tsx`, `SignUpPage.test.tsx` (user-event : saisie, Entrée, 401/422/400/429/500/réseau, double clic, retour après succès, `?retour=` hostile).
10. `✨ feat(web): déconnexion depuis la barre latérale` — `layout/UserMenu.tsx` (nom/e-mail + « Se déconnecter »), `Sidebar.tsx`, tests (purge `queryClient.clear()`, redirection, Précédent renvoie à la connexion, échec réseau → alerte, état inchangé).
11. `✅ test(web): audit a11y des pages d'auth et garde-fous couleurs` — `a11y.test.tsx` (axe sur `/connexion`, `/inscription`, avec erreurs affichées), `color-scan.test.ts` (extension : `components/ui`, `pages/auth`, `UserMenu.tsx` sans `load-*`/`fridge` ; le test existant n'est pas assoupli), vérifie un seul `h1` et le titre de document.
12. `📝 docs(docs): ADR 0008 et plan de l'UI d'authentification` — si non déjà commités (spec/brief/plan/ADR). La doc vivante `docs/increments/numee-rgv.9-ui-auth/` est livrée par `/task-wrap`.

Revue finale : `pnpm lint`, `pnpm typecheck`, `pnpm test` (web + shared), contrôle manuel dev (proxy `/api`, cookie).

## Fichiers

Créer : `packages/shared` (ajouts à `auth.ts`) ; `apps/web/src/{api/auth.ts, api/auth-errors.ts, app/return-path.ts, app/RequireAuth.tsx, app/RedirectIfAuthenticated.tsx, layout/AuthLayout.tsx, layout/UserMenu.tsx, components/ui/{Field,Button,FormError}.tsx, pages/auth/{LoginPage,SignUpPage,useAuthForm}.ts(x)}` et tests associés.
Modifier : `api/client.ts`, `app/router.tsx`, `app/routes.ts`, `i18n/fr.ts`, `layout/Sidebar.tsx`, `theme/tokens.css`, `theme/contrast.test.ts`, `theme/color-scan.test.ts`, `test/render.tsx`, `test/a11y.test.tsx`, `layout/layout.test.tsx`, `layout/HealthStatus.test.tsx`, `api/health.test.tsx`.
Routes API consommées : `GET /auth/get-session`, `POST /auth/sign-in/email`, `/auth/sign-up/email`, `/auth/sign-out` (aucune modification d'API, pas de schéma BDD ni de migration).

## Tableau CA → étape → vérification

| CA                    | Étape(s)       | Vérification                                                                                                                                                                                                                                                                             |
| --------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1 garde de routes   | 5, 8           | `RequireAuth.test` : `/mois` sans session → `/connexion?retour=%2Fmois` ; « Chargement… » `role="status"` sans contenu protégé ni formulaire ; retour sur `/mois` après connexion ; `return-path.test` (`//evil`, `https://`, `/\`, `javascript:`) → accueil                             |
| CA2 déjà connectée    | 8              | test : `/connexion` et `/inscription` avec session → `/aujourdhui` (ou cible valide)                                                                                                                                                                                                     |
| CA3 inscription       | 5, 9           | `SignUpPage.test` : corps `{email,password,name?}` envoyé, `setQueryData(['session'])`, navigation sans rechargement ; nom vide omis                                                                                                                                                     |
| CA4 connexion         | 5, 9           | `LoginPage.test` : e-mail avec espaces/majuscules normalisé via `signInSchema`, redirection vers la page demandée sinon accueil                                                                                                                                                          |
| CA5 validation locale | 4, 9           | tests : e-mail mal formé, mot de passe 7/129 car., champs vides, nom 101 car. → `fetch` non appelé, messages FR par champ, focus sur le premier champ en erreur                                                                                                                          |
| CA6 erreurs API       | 3, 5, 9        | `auth-errors.test` + pages : 401/422/400/429 (avec/sans `Retry-After`)/500/réseau → messages FR exacts, e-mail conservé, mot de passe vidé, bouton désactivé « Connexion… »/« Création… », double clic = 1 appel                                                                         |
| CA7 déconnexion       | 5, 10          | `UserMenu.test` : POST sign-out, cache vidé (`getQueryCache().getAll()` vide), `session` null, redirection `/connexion`, Précédent → garde ; échec → alerte, état inchangé ; 401 : point d'extension `status` documenté (doc vivante)                                                    |
| CA8 a11y et design    | 2, 4, 7, 9, 11 | axe (`/connexion`, `/inscription`, avec erreurs) ; tests de rôles/labels/`autocomplete`/`aria-*`/`aria-pressed`/titre de document/un seul `h1`/lien croisé ; `contrast.test` (paires `error`) ; `color-scan` + `eslint-colors` verts ; `fr.test` exhaustivité ; ESLint `jsx-no-literals` |

## Risques

- **Contraste du nouveau token** : calculé ici, verrouillé par test ; la validation visuelle avec la maquette reste `a-confirmer`.
- **Garde-fou charge** : ne pas l'affaiblir ; le nouveau test de distance de teinte et l'extension du scan l'empêchent de dériver.
- **Tests existants sous garde** : tous passent par `mockApiFetch` ; un oubli de session simulée produit un faux « Chargement… » (échec lisible).
- **Messages Zod partagés ≠ textes de la spec** : seul le code d'issue est utilisé ; un code non mappé retombe sur un message générique (test).
- **Rate limit 5/60 s** : tests manuels en dev peuvent renvoyer 429 (attendu).
- **Redirection ouverte** : couverte par `safeReturnPath` testée avec entrées hostiles ; jamais de `window.location` ni de `<a href>` sur la cible.
- **Flash de contenu** : la garde n'affiche rien de protégé tant que la requête de session n'est pas résolue ; `refetchOnWindowFocus` ne repasse pas en chargement (données existantes conservées).
- **Fuite entre comptes** : `queryClient.clear()` à la déconnexion, testé.
- **Énumération d'e-mails** : message 422 générique, aucun traitement distinct côté client.
- **jsdom** ne calcule pas le contraste rendu : couvert par les ratios de tokens ; vérification visuelle/Playwright renvoyée à rgv.10.
