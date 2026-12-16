# Plan technique — numee-rgv.8 : apps/web, thème, layout sidebar, textes FR

Branche `feature/numee-rgv.8-web-vite-layout`. Décisions : ADR 0006. Chaque étape = un commit gitmoji (types valides : `feat`, `ui`, `test`, `docs`, `config`, `docker`, `deps`, `archi`, `fix`…), en-tête ≤ 72 caractères, pied `Refs: numee-rgv.8`, `pnpm check` (et `pnpm --filter @numee/web test`) vert avant chaque commit, aucun `--no-verify`.

## Étapes

1. **📝 docs(adr)** : `docs/adr/0006-front-tailwind-tokens-i18n-a11y.md` + ce plan. En-tête : `📝 docs(adr): documenter le socle front (ADR 0006)`.
2. **⬆️ deps(web)** : manifeste et installation. `apps/web/package.json` (scripts `dev`, `build` = `tsc --noEmit && vite build`, `preview`, `typecheck`, `test`), dépendances `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@numee/shared` (workspace) ; dev `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `jsdom`, `@testing-library/{react,user-event,jest-dom}`, `axe-core`, `vitest`, `eslint-plugin-react-hooks`, `eslint-plugin-react`, `eslint-plugin-jsx-a11y`, `globals`. Lockfile à jour. Vérifier `pnpm install` sans avertissement bloquant, relever « ignored build scripts » : n'ajouter à `allowBuilds` (commenté) que le strict nécessaire. En-tête : `⬆️ deps(web): ajouter React, Vite, Tailwind et outils de test`.
3. **🔧 config(web)** : `tsconfig.json` (lib `ES2023`, `DOM`, `DOM.Iterable`, `jsx: react-jsx`, types `vite/client`, `@testing-library/jest-dom/vitest` ; include `src`, `vite.config.ts`), `vite.config.ts` (plugins react + tailwind, `server` port/strictPort, proxy via `buildProxy`, `test` jsdom, `setupFiles`, `css: true`), `src/dev/proxy.ts` (`buildProxy(env)` pur) + test, `src/test/setup.ts` (jest-dom, cleanup), `index.html` (`lang="fr"`), suppression de `src/index.ts`. En-tête : `🔧 config(web): configurer Vite, TypeScript, Vitest et proxy dev`.
4. **💄 ui(web)** : thème. `src/theme/tokens.css` (`@theme`, `--color-*: initial`, tokens couleur/espacement/rayon/typo/focus, token `:focus-visible`, `prefers-reduced-motion`), `src/styles.css` (`@import 'tailwindcss'; @import './theme/tokens.css';`), `src/theme/contrast.ts` (ratio WCAG, parse hex minimal). Test `contrast.test.ts` (CA8 ratios, lit les valeurs dans `tokens.css`). En-tête : `💄 ui(web): définir les tokens de thème (palette par défaut)`.
5. **✅ test(web)** : garde-fou couleurs (écrit d'abord, rouge puis vert). `src/theme/color-patterns.ts`, `color-scan.test.ts` (scan des sources hors `tokens.css`, cas négatifs/positifs du détecteur, test sur `index.html`), bloc ESLint `apps/web/**` : globals navigateur, `react-hooks`, `jsx-a11y`, `react/jsx-no-literals`, `no-restricted-syntax` couleurs et chaînes d'attribut, ignorer `apps/web/dist`, test d'exécution de la règle ESLint. En-tête : `✅ test(web): garde-fou aucune couleur en dur (test et ESLint)`.
6. **✨ feat(web)** : textes. `src/i18n/fr.ts` (nav, titres de page, `a11y.skipToContent`, `notFound`, `comingSoon`, `rightPanel` (vide), `health` (statut serveur), erreurs API), `src/i18n/index.ts` (`t`, type `MessageKey`), test d'exhaustivité (aucune valeur vide, clés utilisées). En-tête : `✨ feat(web): centraliser les textes français (i18n/fr)`.
7. **✨ feat(web)** : app et layout. `src/main.tsx`, `src/app/{App,providers,router,routes}.tsx|ts` (`QueryClientProvider` sans retry agressif, `createBrowserRouter`, redirection `/` → `/aujourdhui`), `src/layout/{AppLayout,Sidebar,RightPanel,SkipLink}.tsx` (landmarks `nav`/`main`/`aside`, `NavLink` avec `aria-current="page"`, emojis `aria-hidden`, zone principale `tabIndex={-1}` ciblée par le lien d'évitement, deux colonnes, `min-width` desktop), `src/pages/{Today,Week,Month,Year,Tracking,NotFound}.tsx` (un `h1` chacune, « Cette section arrive bientôt. »), titre de document par page (hook `useDocumentTitle`). Tests Testing Library : CA1-CA4, CA6, CA7 (user-event Tab/Entrée), landmarks. En-tête : `✨ feat(web): ajouter layout sidebar, routes et pages à venir`.
8. **✨ feat(web)** : client API et `useHealth`. `src/api/client.ts` (base `/api`, `credentials: 'same-origin'`, validation Zod via `@numee/shared`, erreurs typées FR), `src/api/health.ts` (`useHealth`), indicateur discret de statut serveur en pied de sidebar (texte, pas seulement couleur ; sans rouge/ambre/vert de charge). Tests avec `fetch` mocké (200, 503, réponse invalide). En-tête : `✨ feat(web): ajouter client API et indicateur d'état serveur`.
9. **✅ test(web)** : audit a11y. `src/test/axe.ts` (`axe-core`, `color-contrast` désactivé car non calculable en jsdom, documenté), test sur chaque page et la 404 (CA8 partie audit), test lien d'évitement, ordre de tabulation. En-tête : `✅ test(web): auditer l'accessibilité des pages avec axe-core`.
10. **🐳 docker(web)** : valider `web.Dockerfile` (`docker compose build web`, vérifier que les symlinks workspace survivent au `COPY apps/web`/`packages`, ajouter `.dockerignore` si absent : `node_modules`, `dist`, `.git`), retirer le commentaire « Non vérifié ». Sonde web dans `tools/deploy-local.mjs` (`GET http://localhost:${WEB_PORT}/` 200 HTML, `GET .../api/health` 200 via nginx) avec décision pure dans `tools/lib/deploy.mjs` + test dans `tools/`. En-tête : `🐳 docker(web): valider l'image web et sonder / et /api/health`. Exécuter `pnpm deploy:local` réellement et consigner la sortie en notes beads ; si Docker est indisponible, ne pas retirer le commentaire et le noter (numee-cin reste ouvert).
11. **📝 docs(docs)** : doc vivante `docs/increments/numee-rgv.8-web-vite-layout/index.html`, index et architecture mis à jour, note beads. En-tête : `📝 docs(docs): documenter l'incrément web-vite-layout`.

Commits de correction éventuels après revue : `🐛 fix(web): …`.

## CA -> étape -> vérification

| CA         | Étape   | Vérification                                                                                                                                                                           |
| ---------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1        | 7       | RTL : rendu sur `/`, 5 liens dans l'ordre (Aujourd'hui, Semaine, Mois, Année, Suivi), h1 Aujourd'hui affiché                                                                           |
| CA2        | 7       | user-event : clic et Entrée sur chaque lien, `location` change, page affichée, un seul `aria-current="page"`, classe sémantique `bg-accent` sur l'actif seulement                      |
| CA3        | 7       | RTL : sur chaque page `nav`, `main` à deux colonnes (région nommée × 2) et `aside` présents                                                                                            |
| CA4        | 7       | RTL : route inconnue -> « Cette page n'existe pas. » + lien « Retour à Aujourd'hui » vers `/aujourdhui`, sidebar présente                                                              |
| CA5        | 4, 5    | `color-scan.test.ts` (sources hors tokens vides de couleur, détecteur validé par cas positifs) ; test des tokens `load-*` et `fridge-*` présents et non référencés par `Sidebar`       |
| CA6        | 6, 7, 5 | test d'exhaustivité de `fr.ts` + ESLint `jsx-no-literals` + test sur textes visibles/`aria-label` : chaque chaîne rendue est une valeur de `fr.ts`                                     |
| CA7        | 7, 9    | user-event : premier Tab = « Aller au contenu principal », Entrée -> focus sur `main`, ordre sidebar, principal, panneau ; focus visible via token + `:focus-visible` (inspection CSS) |
| CA8        | 4, 9    | `contrast.test.ts` : toutes les paires >= 4,5 (texte) ou 3 (UI) ; axe : zéro violation sur les 6 pages                                                                                 |
| Dockerfile | 10      | `pnpm deploy:local` : `/` et `/api/health` répondent 200 via nginx                                                                                                                     |

## Palette par défaut (label `a-confirmer`, à remplacer par la maquette)

Ratios WCAG 2.x calculés (formule de luminance relative). Seuils : 4,5 texte, 3 composants UI.

| Token (paire)                                  | Valeur                | Fond      | Ratio | Seuil |
| ---------------------------------------------- | --------------------- | --------- | ----- | ----- |
| `canvas` (fond crème)                          | `#F7F3EA`             | n/a       |       |       |
| `surface` (cartes)                             | `#FFFFFF`             | n/a       |       |       |
| `ink` (texte)                                  | `#3D3833`             | canvas    | 10,47 | 4,5   |
| `ink` sur surface                              | `#3D3833`             | `#FFFFFF` | 11,59 | 4,5   |
| `ink-muted`                                    | `#665E55`             | canvas    | 5,75  | 4,5   |
| `ink-muted` sur surface                        | `#665E55`             | `#FFFFFF` | 6,37  | 4,5   |
| `on-accent` (texte sur sauge actif)            | `#FFFFFF`             | accent    | 5,99  | 4,5   |
| `accent` (vert sauge, nav active, progression) | `#4A6B4E`             | n/a       |       |       |
| `accent-strong` (texte accent)                 | `#3A5A3E`             | canvas    | 6,99  | 4,5   |
| `accent-strong` sur surface                    | `#3A5A3E`             | `#FFFFFF` | 7,74  | 4,5   |
| `accent-soft` (survol, fond léger)             | `#DDE9DC`             | n/a       |       |       |
| `accent-strong` sur accent-soft                | `#3A5A3E`             | `#DDE9DC` | 6,18  | 4,5   |
| `border` (contours de composants)              | `#8A8176`             | canvas    | 3,46  | 3     |
| `focus` (anneau de focus)                      | `#2F4F33`             | canvas    | 8,29  | 3     |
| `focus` sur surface                            | `#2F4F33`             | `#FFFFFF` | 9,18  | 3     |
| `load-high` (rouge, remplissage)               | `#C0392B`             | `#FFFFFF` | 5,44  | 3     |
| `load-high` sur canvas                         | `#C0392B`             | canvas    | 4,91  | 3     |
| `load-mid` (ambre, remplissage)                | `#B26B00`             | `#FFFFFF` | 4,20  | 3     |
| `load-mid` sur canvas                          | `#B26B00`             | canvas    | 3,80  | 3     |
| `load-low` (vert clair, remplissage)           | `#4F9A47`             | `#FFFFFF` | 3,47  | 3     |
| `load-low` sur canvas                          | `#4F9A47`             | canvas    | 3,14  | 3     |
| `load-high-ink` / `load-high-bg` (pastille)    | `#8C1D18` / `#FBE3E0` |           | 7,45  | 4,5   |
| `load-mid-ink` / `load-mid-bg`                 | `#7A4300` / `#FCEBC8` |           | 6,79  | 4,5   |
| `load-low-ink` / `load-low-bg`                 | `#2F5E2E` / `#DDF0D6` |           | 6,34  | 4,5   |
| `fridge-ink` / `fridge-bg` (texte frigo)       | `#27465E` / `#E4F0F8` |           | 8,53  | 4,5   |
| `fridge-border` (pointillé) sur fridge-bg      | `#5A8BAD`             | `#E4F0F8` | 3,16  | 3     |
| `fridge-border` sur canvas                     | `#5A8BAD`             | canvas    | 3,31  | 3     |

Notes : l'anneau de focus `#2F4F33` n'a que 1,53:1 contre le fond `accent` ; il est donc tracé avec un décalage (`outline-offset`) de sorte qu'il borde le fond clair adjacent (ratio vérifié contre canvas/surface). Les remplissages de charge `load-mid`/`load-low` sont pris à ≥ 3:1 contre blanc et crème pour les jauges ; tout texte de charge utilise les paires `*-ink`/`*-bg`. Le test de contraste lit les valeurs dans `tokens.css`, donc une palette issue de la maquette doit repasser le test.

## Risques

- **Compatibilité versions** : TS 6 et `typescript-eslint`/plugins React (`eslint-plugin-react`, `jsx-a11y`, `react-hooks`) peuvent ne pas déclarer ESLint 10 / TS 6 en peer ; `vitest` 5 vs Vite 8 ; `jsdom` 31 vs `engine-strict` (Node 22.22). Plan : vérifier à l'étape 2 avec `pnpm install`, `pnpm why`, `pnpm view <paquet> peerDependencies engines`. Repli : règles équivalentes minimales sans plugin (documenté), jamais `--force`/`--legacy-peer-deps` ; si un paquet est incompatible, ouvrir un bead et le noter dans l'ADR.
- **pnpm 12 approve-builds** : `allowBuilds` ne contient qu'`esbuild: false`. Un nouveau paquet à script de build (ex. `esbuild` via Vitest, `@tailwindcss/oxide`, `lightningcss`) sera signalé « ignored build scripts » ; approuver seulement si l'exécution échoue sans, chaque entrée commentée, et `pnpm install --frozen-lockfile` reste vert.
- **Dockerfile web** : symlinks de workspace après `COPY apps/web`/`packages` (install avant copie) ; `tsconfig.base.json` copié avant install (OK) mais `tsc --noEmit` du build doit se passer de tout fichier non copié (pas de `eslint.config`, `.env`) ; taille du contexte (`.dockerignore`). Si le build casse, ajouter un `pnpm install --offline --frozen-lockfile` après copie.
- **Scan couleurs : faux positifs** (ancres `#section`, `href="#main"`, identifiants hex dans les tests) : affiner la regex (hex après `#` borné aux contextes valeur CSS/chaîne de couleur) avec cas négatifs, jamais exclure des fichiers entiers hors `tokens.css`.
- **jsdom et CSS** : jsdom ne résout pas les classes Tailwind ; les tests CA2/CA7 vérifient classes sémantiques et attributs ARIA, pas le rendu. Écart maquette (mise en page) : revue visuelle manuelle à la revue de code, tâche de correction `a-confirmer`.
- **Maquette inaccessible** : navigation à emojis, dimensions et libellés exacts non confirmés ; défauts documentés dans la spec (décisions 1 et 6).
- **Tests et base** : tâche front sans base de données ; ne pas lancer avec une tâche `db`. `pnpm deploy:local` nécessite Docker, `.env` présent et ports libres.
- **Vite `loadEnv`** : `.env` absent en CI/Docker : valeurs par défaut (3000 / 5173) ; le build ne doit lire aucune variable.
