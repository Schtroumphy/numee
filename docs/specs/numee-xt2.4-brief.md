# Brief de contexte · numee-xt2.4 · Vision board et liste des objectifs (US-A1)

Epic xt2 (Année). Tâche **web uniquement** : aucune route, aucun schéma, aucune migration attendus. Dépend de xt2.3 (livrée : CRUD objectifs, image, archivage). L'API renvoie déjà `imageUrl`, `progress`, `domainId`, `status`.

## 1. Exigences (PRD §4.1, US-A1)

- Tuiles, une par domaine ; emoji du domaine en grand, titre de l'objectif, barre de progression **vert sauge**.
- Une image déposée remplace l'emoji.
- Toggle **vision board / liste**.
- La maquette Année (https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U) prime sur le texte pour la mise en page. Elle n'est pas lisible depuis le dépôt : l'implémenteur doit la consulter, et noter tout écart (voir §5).

## 2. Existant à réutiliser (apps/web/src)

- `pages/Year.tsx` : `PageLayout` + `LifeDomainsSection` + `GoalsSection`. Commentaire à mettre à jour (« vision board arrive avec xt2.4 »).
- `pages/year/GoalsSection.tsx` : porte déjà l'année affichée (précédente/suivante, bornes `GOAL_YEAR_MIN/MAX`), requêtes (`useAnnualGoals`, `useLifeDomains`), séparation `active` / `archived`, état `editing` (formulaire en ligne à la place de la tuile), `archivingId` (dialogue en ligne), notice, état vide, bloc « Archivés » (bouton `aria-expanded`), retour de focus après archivage (`data-goal-archive`, `headingRef`). Rend aujourd'hui `<ul aria-label="Liste des objectifs" className="grid gap-3 sm:grid-cols-2">` de `GoalTile` : **c'est de fait une grille de cartes de gestion**, pas un vision board. Conserver l'orchestration, ajouter l'état de vue ici.
- `pages/year/GoalTile.tsx` : carte de **gestion** (image ou emoji via `GoalImageDropzone`, `h3` titre, « Domaine : X », description, `role="progressbar"` + texte « N % », boutons Modifier / Archiver ou Désarchiver). Pour archivés : image seule (pas d'emoji).
- `pages/year/GoalImageDropzone.tsx` : dépôt + boutons natifs, `data-testid="goal-dropzone"`, annonces, erreurs `role="alert"`. L'emoji du domaine (repli `goals.fallbackEmoji` 🎯) y est affiché quand pas d'image. Prop `emoji`. À reprendre tel quel dans la tuile vision board, ou en extraire l'affichage visuel (emoji/image) en petit composant partagé entre les deux vues.
- `pages/year/progress.ts` : seulement `yearOf` / `currentYear` (pas de logique de progression). Pas de règle métier à ajouter : la progression est une valeur saisie 0..100, affichage seul. Si un calcul apparaît (ex. regroupement par domaine), il va dans `packages/domain`, jamais dans le composant.
- `GoalForm.tsx`, `ArchiveGoalDialog.tsx` : inchangés, réutilisés dans les deux vues.
- `api/annual-goals.ts`, `api/client.ts` (`apiUrl` pour `imageUrl`) : inchangés.
- `components/ui/{Button,Field,FormError}` : aucun composant de toggle/segmenté existant ; en créer un petit (ex. `components/ui/ViewToggle.tsx`) plutôt que du balisage ad hoc.
- Convention de nommage des tests : `GoalsSection.test.tsx` (Vitest + Testing Library, `renderApp`, `auditA11y` axe, mock fetch maison avec `Call[]`), `LifeDomainsSection.test.tsx`; e2e : `e2e/tests/annual-goals.spec.ts`, `a11y.spec.ts`.

## 3. Thème, i18n (ADR 0006)

- Tokens (`theme/tokens.css`, seul fichier de couleurs) : `canvas`, `surface`, `ink`, `ink-muted`, `border`, `accent` (**vert sauge #4a6b4e**), `accent-strong`, `accent-soft`, `on-accent`, `focus`, `error`/`error-bg`. Rayons `rounded-card` / `rounded-control`. La barre actuelle utilise déjà `bg-accent` : c'est le « vert sauge » de US-A1.
- **Interdits** : `load-high/mid/low*` (rouge/ambre/vert de charge) pour la progression, `fridge-*`, toute couleur brute (scans `color-scan*.test.ts`, règle ESLint). Ne pas faire varier la couleur de la barre selon le pourcentage.
- Textes : tout dans `i18n/fr.ts` (clé `goals.*`), parité vérifiée par `fr.test.ts`. À ajouter : libellé du groupe de vues, « Vision board », « Liste », éventuel label de liste/grille. Pas de chaîne en dur.

## 4. Contraintes design et accessibilité

- Contraste AA : texte sur image impossible à garantir. Garder le titre **hors de l'image** (sous l'emoji/image, sur `surface`), ou poser un fond `surface`/`canvas` uni derrière tout texte. Le contraste des tokens est testé par `contrast.test.ts` : tout nouveau couple texte/fond doit en faire partie.
- Barre : `role="progressbar"` avec `aria-valuenow/min/max` et nom accessible « Avancement de {titre} » (tests existants en dépendent) ; la valeur doit aussi exister en texte (pas la couleur seule).
- Image : `alt` = titre de l'objectif ; emoji décoratif (`aria-hidden`) puisque le titre et le domaine sont en texte. Image avec `object-cover` et hauteur fixe pour garder une grille régulière.
- Toggle : deux boutons natifs avec `aria-pressed` (ou `radiogroup`), accessibles au clavier (Tab, Entrée/Espace), focus visible via `:focus-visible` global, cible >= 44 px (`min-h-11`, comme le bouton Archivés). Le changement de vue ne doit pas perdre le focus sur le toggle ; annoncer la vue active.
- Clavier : chaque tuile garde Modifier / Archiver / sélecteur d'image atteignables ; ordre de tabulation = ordre visuel (pas de `order-*` ni de positionnement qui le casse). `prefers-reduced-motion` déjà géré globalement (pas de transition indispensable).
- Desktop uniquement (`--layout-min-width: 72rem`) : grille responsive par colonnes de `grid`, pas de mobile.
- Persistance du choix de vue : le PRD n'en dit rien. Défaut proposé : vision board par défaut, choix mémorisé côté navigateur (`localStorage`, clé unique, repli silencieux si indisponible) ; à documenter dans la spec, label `a-confirmer` si doute. Pas de table ni de préférence serveur.

## 5. Écarts probables avec la maquette Année (à confirmer en la consultant)

1. **Tuile actuelle = carte de gestion** (description, « Domaine : X », deux boutons, zone de dépôt pointillée). La maquette montre une tuile visuelle : emoji/image en grand, titre, barre. Les actions de gestion (Modifier, Archiver, image) doivent rester accessibles sans alourdir la tuile (ex. barre d'actions sous la tuile, ou visibles au focus/survol ET au clavier ; jamais seulement au survol).
2. **« Une tuile par domaine »** : le PRD et le modèle autorisent plusieurs objectifs par domaine et par année (aucune unicité en base). Défaut à documenter : une tuile par objectif, ordre par position du domaine (déjà l'ordre renvoyé par `listByYear`), sans regroupement ni tuile vide pour un domaine sans objectif. Ne pas créer de contrainte d'unicité.
3. **Vue liste** : à définir (lignes compactes : petit emoji/image, titre, domaine, barre, pourcentage, actions) ; la grille 2 colonnes actuelle sert de point de départ pour le vision board, pas pour la liste.
4. **Description** : absente de la tuile vision board (visible en liste ou dans le formulaire d'édition) ; à vérifier sur la maquette.
5. **Archivés** : le bloc reste identique dans les deux vues (hors périmètre visuel de la maquette), sans dépôt d'image.
6. **Dépôt d'image** : la zone pointillée de gestion ne doit pas dominer la tuile ; la tuile entière peut servir de cible de dépôt tant que les boutons natifs restent le chemin clavier.
7. Titre de section « Objectifs » et ajout « Nouvel objectif » : conservés sauf indication contraire de la maquette.

## 6. Tests attendus

- Mettre à jour `GoalsSection.test.tsx` sans en affaiblir aucun (sélecteurs par libellés ARIA existants : « Modifier {titre} », « Archiver {titre} », `goal-dropzone`, `progressbar`, « Liste des objectifs »). Si la liste/grille change de rôle ou de libellé, adapter explicitement et le dire.
- Nouveaux : vue par défaut ; bascule vers liste puis retour ; état `aria-pressed` ; image remplace l'emoji dans les deux vues ; emoji du domaine ou repli 🎯 ; barre avec `aria-valuenow` ; mémorisation du choix ; axe sans violation dans chaque vue ; parcours clavier du toggle.
- e2e : étendre `annual-goals.spec.ts` (bascule + persistance) et vérifier `a11y.spec.ts` pour la page Année.
- Aucune couleur en dur : `color-scan` doit rester vert.

## 7. Décisions et doc liées

- ADR 0006 (tokens, i18n, a11y), ADR 0011 (schéma Année), ADR 0012 (images : URL servie par l'API authentifiée, image via `apiUrl`).
- Docs vivantes : `docs/increments/numee-xt2.3-objectifs-annuels/index.html`, `numee-xt2.2-domaines-vie`, `numee-xt2.1-schema-annee`. Brief précédent : `docs/specs/numee-xt2.3-brief.md` (§1 web, question « vert sauge » vs couleurs de charge, tranchée ici : `accent`).
- Pas d'ADR nécessaire a priori (aucune déviation de stack). Un ADR court ne se justifie que si la persistance du choix de vue sort du `localStorage`.

## 8. Risques

- Régression des tests xt2.3 si le markup des tuiles change (libellés, rôles).
- Dépôt d'image et focus après archivage/édition dans une vue différente (`data-goal-archive`, `headingRef`).
- Images de proportions variées : prévoir ratio fixe et `object-cover`, avec `alt`.
