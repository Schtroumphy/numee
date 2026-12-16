# ADR 0006 — Front : Tailwind 4 CSS-first, tokens uniques, textes FR centralisés, audit a11y, garde-fou couleurs

- **Statut** : proposé
- **Date** : 2026-12-16
- **Tâche** : numee-rgv.8

## Contexte

`apps/web` n'est qu'un squelette. Le PRD §8.1 impose React, TypeScript, Vite, React Router, TanStack Query et Tailwind avec tokens de thème ; §6 impose des tokens dans un seul fichier, aucune couleur en dur, l'accessibilité AA et la navigation clavier ; §7 impose des textes centralisés pour une i18n ultérieure. La maquette n'est pas consultable par l'agent : aucune valeur hexadécimale n'est connue. Le proxy nginx de production retire le préfixe `/api` avant l'API (ADR 0005 §5). Aucune déviation de la stack : cet ADR fixe les choix d'application.

## Décision

1. **Versions** : Vite 8, `@vitejs/plugin-react` 6, React 19, `react-router` 8 en mode « library » (`createBrowserRouter`, pas de mode framework), TanStack Query 5, Tailwind 4 via `@tailwindcss/vite`. À confirmer à l'installation (compatibilité TS 6, `engine-strict`, peers de Vitest 5) ; aucun contournement par `--force`.
2. **Tailwind 4 CSS-first, un seul fichier de tokens.** Pas de `tailwind.config.*`. `apps/web/src/theme/tokens.css` contient l'unique `@theme` (couleurs sémantiques, espacements, rayons, typographie, focus). Il remplace la palette Tailwind par défaut (`--color-*: initial;`) : les classes de palette brute (`bg-red-500`) n'existent donc pas. Les composants n'emploient que des classes sémantiques (`bg-canvas`, `bg-surface`, `text-ink`, `bg-accent`, `bg-load-high`, `border-fridge`). Rouge/ambre/vert clair (charge) et bleu givré (frigo) sont des tokens à usage réservé, jamais utilisés par la navigation (PRD §6).
3. **Textes FR dans `apps/web/src/i18n/fr.ts`.** Objet `as const` typé, clés hiérarchiques (`nav.today`, `a11y.skipToContent`, `notFound.title`…), accès par un `t(key)` typé sur l'union des chemins de clés. Pas de bibliothèque i18n : l'objet est la future frontière de traduction (un second fichier `en.ts` de même type viendra plus tard). Aucun texte littéral dans le JSX, imposé par ESLint `react/jsx-no-literals` (+ interdiction des chaînes littérales dans `aria-label`, `title`, `alt` via `no-restricted-syntax`) et par un test d'exhaustivité (clés utilisées existent, aucune valeur vide).
4. **Audit a11y automatisé : `axe-core` appelé directement** dans un utilitaire de test maison (`src/test/axe.ts`, ~20 lignes : `axe.run(container, { rules: { 'color-contrast': { enabled: false } } })` puis assertion `violations` vide avec message lisible). Pas de `vitest-axe`/`jest-axe` (peers Vitest incertains, dépendance en plus, cohérent avec l'ADR 0003). jsdom ne calcule pas les couleurs rendues : le contraste est couvert par un **test de ratio WCAG sur les paires de tokens** (fonction pure de calcul dans `src/theme/contrast.ts`, paires déclarées dans `contrast.test.ts` et lues dans `tokens.css`). Complément lint : `eslint-plugin-jsx-a11y` si compatible ESLint 10, sinon règles équivalentes minimales documentées. Pas de Playwright ici (rgv.10).
5. **Garde-fou « aucune couleur en dur », deux niveaux.** (a) Test Vitest **faisant foi** : scan de `apps/web/src/**/*.{ts,tsx,css}` et `index.html` hors `src/theme/tokens.css`, qui échoue sur hex (`#rgb[a]`, `#rrggbb[aa]`), `rgb(`, `rgba(`, `hsl(`, `hsla(`, `oklch(`, `oklab(`, `lab(`, `lch(`, `color(`, `color-mix(`, noms CSS de couleur utilisés comme valeur, classes arbitraires `[#…]`, classes de palette Tailwind par défaut (`(bg|text|border|ring|fill|stroke|from|to|via|outline|divide|decoration|shadow)-(red|amber|…|slate)-\d+`, `bg-white`, `text-black`). Le détecteur est une fonction pure testée avec cas positifs et négatifs (preuve qu'il détecte). (b) Règle ESLint `no-restricted-syntax` (sélecteurs `Literal` et `TemplateElement` à regex équivalentes) sur `apps/web/src/**/*.{ts,tsx}` : retour rapide dans l'éditeur et au pre-commit, ne remplace pas le test (ne lit pas le CSS). La source de la regex est partagée (`src/theme/color-patterns.ts`) pour le test ; la copie ESLint est vérifiée par un test qui exécute la règle sur un extrait fautif (`ESLint` API).
6. **Proxy dev Vite identique à nginx.** `server.proxy['/api']` → `http://localhost:${API_PORT}` avec `rewrite: (p) => p.replace(/^\/api/, '')`. La config est produite par une fonction pure `buildProxy(env)` (testée). `vite.config.ts` lit `.env` à la racine du dépôt via `loadEnv(mode, repoRoot, '')` (le script `dev` n'est pas lancé avec `--env-file`) : `API_PORT` (défaut 3000), `WEB_PORT` (défaut 5173, `strictPort`). Le front appelle toujours `/api/...` en chemin relatif, même origine, donc pas de CORS et cookies de session simples.
7. **Routes en français**, extensibles : `/` redirige vers `/aujourdhui`, puis `/semaine`, `/mois`, `/annee`, `/suivi`, `*` → introuvable. Un route layout racine (`AppLayout`) accueillera la protection d'auth de rgv.9 sans refonte. Table de routes unique `src/app/routes.ts` (chemins et clés de libellé), partagée par la sidebar et le routeur.
8. **Palette par défaut, à confirmer** : valeurs proposées et ratios WCAG dans `docs/specs/numee-rgv.8-plan.md` §Palette. Elles vivent seulement dans `tokens.css` ; les remplacer par celles de la maquette ne touche aucun composant. Label `a-confirmer`.
9. **Validation réelle du Dockerfile web** : `pnpm deploy:local` doit construire l'image, servir `GET /` (HTML) et `GET /api/health` (200 via nginx). Une sonde web est ajoutée à `deploy-local` (fonction pure de décision testée dans `tools/lib/deploy.mjs`). Le commentaire « Non vérifié » est retiré seulement après ce succès.

## Alternatives écartées

- `tailwind.config.js` + variables CSS : abandonné par Tailwind 4 ; deux sources de vérité.
- Un module TS de tokens généré vers CSS : couche de génération inutile, le CSS reste la vérité de Tailwind.
- `react-i18next` / `i18next` : dépendance et runtime superflus pour une seule langue ; le PRD demande seulement la centralisation.
- `vitest-axe`/`jest-axe` : voir §4. Playwright + axe : plus fidèle (contrastes réels) mais installe des navigateurs, renvoyé à rgv.10.
- Règle ESLint seule pour les couleurs : ne couvre pas le CSS ni les classes composées dynamiquement.
- Variable `VITE_API_URL` absolue : casse l'identité dev/prod et impose le CORS.

## Conséquences

- Changer un thème = éditer `tokens.css` seul ; le test de contraste protège contre les régressions AA.
- Le test de scan est un contrat : tout nouveau fichier source de couleur doit passer par un token ; un faux positif se corrige en affinant le détecteur (avec cas de test), jamais en l'ignorant.
- `axe` côté jsdom ne vérifie pas le contraste rendu ni la mise en page : une vérification visuelle/Playwright reste utile en rgv.10.
- Le front consomme `@numee/shared` en TS source (comme l'API) ; le build Docker doit conserver `COPY packages`.
- Écart possible avec la maquette : tâche de correction limitée à `tokens.css` et aux libellés `fr.ts`.
