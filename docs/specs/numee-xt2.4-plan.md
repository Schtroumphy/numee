# Plan technique · numee-xt2.4 · Vision board et liste des objectifs

Références : `docs/specs/numee-xt2.4.md` (CA1 à CA8), brief `numee-xt2.4-brief.md`, PRD §3, §4.1 (US-A1), §5, §7, §8.3, ADR 0006, 0011, 0012. Nouvel ADR : **0013** (préférence de vue en `localStorage`, module unique).

## 1. Périmètre technique

Web uniquement. **Aucune** route, migration, table ni schéma Zod : l'API renvoie déjà `imageUrl`, `progress`, `domainId`, `status` ; `useAnnualGoals(year)` et `useLifeDomains()` suffisent (la jointure se fait côté client, les domaines étant déjà en cache : une requête de plus n'apporte rien). Le front reçoit les objectifs dans l'ordre de création (spec : plus ancien d'abord) ; le tri par domaine est refait par la fonction de domaine, sans dépendre de l'ordre de l'API.

Écart de maquette : la maquette Année n'est pas lisible depuis le dépôt. Décisions par défaut ci-dessous, à confronter à la maquette en phase C ; tout écart est noté sur la tâche beads.

## 2. Règle métier (packages/domain)

Nouvelle fonction pure dans `packages/domain/src/goals.ts` (exportée par `index.ts`) :

```
groupGoalsByDomain<G extends {domainId: string; createdAt: string}, D extends {id: string; position: number}>(
  goals: readonly G[], domains: readonly D[]
): { domain: D; goals: G[] }[]
```

- Exclut les domaines sans objectif (CA3) ; groupes triés par `position` du domaine ; objectifs d'un groupe triés par `createdAt` croissant (égalité : ordre d'entrée, tri stable).
- Objectif dont le domaine est inconnu (cache en retard) : ignoré par la fonction ; le composant le rend dans un groupe final sans intitulé de domaine plutôt que de le perdre (voir §3, repli). Pour garder la logique hors du composant, la fonction renvoie aussi `orphans: G[]` : signature finale `{ groups, orphans }`.
- Types structurels (pas d'import de `@numee/shared`) pour garder `domain` sans dépendance.
- Vérifier au début de la phase C le nom exact des champs (`position`, `createdAt`) dans `AnnualGoalOutput` / `LifeDomainOutput` ; si `createdAt` est absent de la sortie, trier sur l'ordre d'entrée (stable) et le documenter, sans modifier l'API.

La progression est une valeur saisie 0..100 : aucun calcul, donc rien d'autre dans le domaine.

## 3. Fichiers

### Créer

| Fichier                                                                                                                                | Rôle                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/lib/view-preference.ts`                                                                                                  | `readGoalsView(userId): 'board'\|'list'`, `writeGoalsView(userId, view)` ; seul accès à `localStorage` (ADR 0013), `try/catch`, repli `board`.                                                                                                                                                                                                                                                            |
| `apps/web/src/components/ui/ViewToggle.tsx`                                                                                            | Groupe de deux boutons natifs `aria-pressed`, générique (`options`, `value`, `onChange`, `label`), `min-h-11`, focus visible global.                                                                                                                                                                                                                                                                      |
| `apps/web/src/components/ui/ProgressBar.tsx`                                                                                           | `role="progressbar"` + `aria-valuenow/min/max` + `aria-label` fournis ; remplissage `bg-accent`, piste `bg-canvas` + bordure `border-border` ; valeur texte `{n} %` à côté (`text-ink`). Extrait de `GoalTile` (même markup, tests existants inchangés), réutilisable ailleurs (mois, semaines). Largeur du remplissage bornée 0..100 ; aucune variation de couleur.                                      |
| `apps/web/src/pages/year/GoalVisual.tsx`                                                                                               | Affichage visuel commun : image (`<img src={apiUrl(imageUrl)} alt={title} loading="lazy" decoding="async">`, `object-cover`, hauteur fixe) ou emoji du domaine (`aria-hidden`, repli `goals.fallbackEmoji`). `onError` de l'image : état local qui bascule sur l'emoji (cas limite « image qui ne se charge pas »). Réinitialisé si `imageUrl` change (clé = `imageUrl`). Props `size: 'large'\|'small'`. |
| `apps/web/src/pages/year/GoalBoard.tsx`                                                                                                | Vue vision board : sections par domaine (`<section aria-labelledby>` + `h3` nom du domaine) contenant `<ul>` en grille (`grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4`) de `GoalCard`.                                                                                                                                                                                                      |
| `apps/web/src/pages/year/GoalCard.tsx`                                                                                                 | Tuile visuelle : `GoalVisual large`, titre (`line-clamp-2`, `title=` complet), `ProgressBar`, actions.                                                                                                                                                                                                                                                                                                    |
| `apps/web/src/pages/year/GoalList.tsx`                                                                                                 | Vue liste : `<ul aria-label="Liste des objectifs">` de lignes (`GoalRow`) triées par la même fonction de domaine (domaine par ordre, puis création), sans intitulés de groupe (le domaine est dans la ligne).                                                                                                                                                                                             |
| `apps/web/src/pages/year/GoalRow.tsx`                                                                                                  | Ligne : `GoalVisual small`, titre, `Domaine : X`, `ProgressBar`, actions.                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/src/lib/view-preference.test.ts`, `GoalBoard.test.tsx`, `ProgressBar.test.tsx`, `ViewToggle.test.tsx`, `GoalVisual.test.tsx` | Voir §6.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `docs/adr/0013-preference-vue-objectifs-localstorage.md`                                                                               | Déjà écrit.                                                                                                                                                                                                                                                                                                                                                                                               |

### Modifier

- `packages/domain/src/goals.ts`, `index.ts`, `goals.test.ts` : `groupGoalsByDomain`.
- `apps/web/src/pages/year/GoalsSection.tsx` : ajoute l'état `view` (initialisé par `readGoalsView(userId)`, `useSession`), le `ViewToggle` (placé à côté du sélecteur d'année, au-dessus de la liste), choisit `GoalBoard` ou `GoalList`. **Conserve** : année, bornes, `editing`, `archivingId`, `notice`, état vide, bloc Archivés, retour de focus (`data-goal-archive`, `headingRef`). `renderGoal` (formulaire en ligne, dialogue d'archivage) est passé aux deux vues comme fonction de rendu (`renderItem`) : édition et archivage s'affichent à la place de la tuile ou de la ligne, dans la vue courante, sans changer de mode (CA5).
- `apps/web/src/pages/year/GoalTile.tsx` : **conservé** pour la liste des archivés (inchangé : image seule, Désarchiver) ; sa barre utilise `ProgressBar`. Le mode actif n'est plus rendu par `GoalTile` (devient `GoalCard` / `GoalRow`). Renommage non nécessaire.
- `apps/web/src/pages/Year.tsx` : commentaire à jour.
- `apps/web/src/i18n/fr.ts` : clés `goals.view.{label:'Affichage des objectifs', board:'Vision board', list:'Liste'}`, `goals.groupLabel`/`goals.boardLabel` si besoin. `fr.test.ts` vérifie la parité. Aucune chaîne en dur.
- `apps/web/src/theme/color-scan-auth.test.ts` : liste blanche d'un fichier pour `localStorage` (ADR 0013) + test du module.
- `e2e/tests/annual-goals.spec.ts`, `e2e/tests/a11y.spec.ts` : voir §6.
- Aucun nouveau token : `accent`, `surface`, `canvas`, `border`, `ink`, `ink-muted`, `accent-soft`, `accent-strong`, `rounded-card`, `rounded-control` suffisent. Aucun couple de couleurs nouveau (titre `text-ink` sur `bg-surface`, % `text-ink` sur `bg-surface`, intitulé de groupe `text-ink` ou `text-ink-muted` sur `bg-canvas` : couples déjà couverts par `contrast.test.ts` ; vérifier `ink-muted/canvas` et l'ajouter si absent).

## 4. Conception des vues

**Tuile (GoalCard)**, de haut en bas, sur `bg-surface border-border rounded-card p-4` : visuel (emoji `text-6xl` centré dans un cadre `h-32 bg-canvas`, ou image `h-32 w-full object-cover rounded-control`), titre `font-semibold text-ink` tronqué sur 2 lignes avec `title`, barre + « N % », puis la rangée d'actions. Le titre est **sous** le visuel, jamais sur l'image (contraste AA garanti). Description non affichée (décision spec) ; Domaine : porté par l'intitulé de groupe, et repris en `sr-only` dans la tuile pour l'annonce (CA8).

**Actions (CA5)** : conserver des boutons natifs « Modifier {titre} » et « Archiver {titre} » (libellés des tests existants) et le sélecteur d'image de `GoalImageDropzone`. Pour que la tuile reste visuelle sans cible de dépôt pointillée dominante : le dépôt de fichier est géré sur toute la tuile (réutilisation de la logique de `GoalImageDropzone`, extraite en hook `useGoalImageUpload(goal)` si nécessaire pour ne pas dupliquer), les boutons natifs « Choisir/Remplacer/Retirer l'image » restent le chemin clavier, sous la rangée d'actions, en `variant secondary`, jamais visibles seulement au survol. `data-testid="goal-dropzone"` conservé sur l'élément qui reçoit le dépôt. Si l'extraction dépasse le raisonnable, `GoalImageDropzone` est réutilisé tel quel dans une variante compacte (prop `compact`) : choix tranché à l'implémentation sans changer ses libellés ni ses annonces.

**Clic sur la tuile** (décision spec : ouvre la modification) : le bouton « Modifier {titre} » porte un pseudo-élément étirant sa zone cliquable sur la tuile (`after:absolute after:inset-0`, tuile `relative`), les autres boutons en `relative z-10`. Pas de `onClick` sur un `li`, pas d'interactif imbriqué, ordre de tabulation = ordre visuel.

**Ligne (GoalRow)** : `flex items-center gap-4` : visuel 48 px, bloc titre (tronqué) + « Domaine : X » (`text-ink-muted`), barre `w-48` + %, actions à droite. Description affichée sous le titre en une ligne tronquée (vue liste, brief §5 point 4).

**Toggle** : `role="group"` nommé « Affichage des objectifs », deux boutons `aria-pressed`, bouton actif `bg-accent text-on-accent`, inactif `bg-surface text-ink hover:bg-accent-soft`. Le focus reste sur le bouton pressé après bascule (composant stable, non remonté) ; la vue active est exposée par `aria-pressed` et un `aria-live="polite"` `sr-only` n'est **pas** ajouté (redondant avec `aria-pressed`).

**Vide / sans domaine / chargement / erreur** : états actuels de `GoalsSection` inchangés et communs aux deux vues (CA : identique dans les deux vues). Le toggle reste visible dans ces états.

**Orphelins** : groupe sans titre visible rendu en dernier (`aria-label` générique via i18n `goals.otherDomain`), jamais d'objectif perdu.

**Largeur** : `grid auto-fill minmax(14rem,1fr)` pour les tuiles ; la liste en flex avec `min-w-0` + `truncate` ; utilisable de 72 rem à ultra-large (CA8). `prefers-reduced-motion` : aucune animation ajoutée.

## 5. Couverture des critères d'acceptation

| CA  | Réalisation                                                                                                                                                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1 | `view` initial `board` ; `GoalBoard` rend les `active` de l'année (filtre existant `year` + `status`) ; archivés exclus (déjà séparés).                                                                                                        |
| CA2 | `GoalVisual` : image si `imageUrl`, sinon emoji ; `onError` → emoji ; retrait d'image invalide le cache (mutation existante) → emoji.                                                                                                          |
| CA3 | `groupGoalsByDomain` (domain) ; `h3` par groupe ; groupes vides absents.                                                                                                                                                                       |
| CA4 | `ViewToggle` + `view-preference` (ADR 0013), libellés « Vision board » / « Liste ».                                                                                                                                                            |
| CA5 | `renderItem` partagé : mêmes handlers, formulaire/dialogue en ligne dans la vue courante ; archives et « Nouvel objectif » hors des vues, donc identiques.                                                                                     |
| CA6 | `ProgressBar` : `style width: N%`, texte `N %`, seule classe `bg-accent`.                                                                                                                                                                      |
| CA7 | Aucune nouvelle requête ; les hooks existants sont filtrés par `user_id` côté API. La clé `localStorage` inclut le `userId` de session. Test d'isolation e2e/intégration existant de xt2.3 conservé ; ajout d'un test de clé par utilisatrice. |
| CA8 | Boutons natifs, `aria-pressed`, `role=progressbar` nommé, `alt` = titre, titre complet en `title` + texte accessible, groupes en `section aria-labelledby`, axe dans chaque vue, `min-h-11`.                                                   |

## 6. Tests attendus

**Domaine (Vitest, couverture ≥ 90 %)** `goals.test.ts` : regroupement et ordre des domaines (CA3) ; tri par création dans un groupe ; domaine sans objectif absent ; plusieurs objectifs d'un même domaine ; orphelin ; liste vide ; entrées non mutées.

**Web, `GoalsSection.test.tsx`** : **tous les tests existants conservés tels quels** (libellés « Modifier {titre} », « Archiver {titre} », `goal-dropzone`, `progressbar`, « Liste des objectifs », archives, focus après archivage, erreurs). Un seul changement attendu et signalé : le conteneur de la vue par défaut est désormais le vision board (le rôle `list` « Liste des objectifs » n'existe qu'en vue liste ; les assertions qui le visaient passent en basculant la vue, ou ciblent `getAllByRole('listitem')`/les libellés ARIA). Aucune assertion supprimée ni relâchée ; si un test doit s'adapter, la modification est listée dans la note beads. Ajouts :

- CA1 : vue par défaut = tuiles ; chaque tuile a emoji du domaine, titre, barre avec `aria-valuenow`, `N %` ; archivés et autre année absents.
- CA2 : image remplace l'emoji dans les deux vues (alt = titre) ; retrait → emoji ; `error` sur l'image → emoji ; repli 🎯 sans emoji de domaine.
- CA3 : intitulés de groupes dans l'ordre des domaines ; domaine sans objectif sans groupe.
- CA4 : toggle `aria-pressed` ; bascule liste puis retour ; persistance après démontage/remontage ; valeur invalide ou stockage indisponible → vision board ; deux utilisatrices, deux clés.
- CA5 : depuis chaque vue, Nouvel objectif, Modifier (formulaire en ligne), image, Archiver (+ focus), archives ; la vue reste la même.
- CA6 : 0, 50, 100 % : largeur de remplissage, texte lisible, classe `bg-accent` seule (aucune classe `load-*`).
- CA8 : `auditA11y` (axe) dans chaque vue, y compris états vide et formulaire ouvert ; toggle au clavier (Tab, Entrée, Espace) ; titre long tronqué avec `title`.
- `view-preference.test.ts` ; `ViewToggle.test.tsx` ; `ProgressBar.test.tsx` ; `GoalVisual.test.tsx`.

**Scans** : `color-scan*.test.ts` verts (aucune couleur brute, aucun `load-*`/`fridge-*`) ; `color-scan-auth` : liste blanche étroite (ADR 0013) ; `fr.test.ts` parité ; `contrast.test.ts` couvre les couples utilisés.

**e2e** (`annual-goals.spec.ts`) : créer deux objectifs dans deux domaines → tuiles groupées ; bascule en liste, rechargement, la liste reste ; retour au vision board ; image visible à la place de l'emoji ; isolation A/B sur l'écran Année. `a11y.spec.ts` : axe sur la page Année dans les deux vues.

## 7. Risques et parades

- **Régression des tests xt2.3** (markup des tuiles) : conserver libellés ARIA, `data-goal-archive`, `goal-dropzone`, `headingRef` ; lancer `GoalsSection.test.tsx` après chaque étape.
- **Scan « pas de stockage navigateur »** : exception étroite et testée (ADR 0013), pas de contournement.
- **Tuile cliquable vs interactifs imbriqués** : pseudo-élément étiré + `z-10`, vérifié par axe et test clavier.
- **Focus après archivage/édition** selon la vue : tests dans les deux vues.
- **Dépôt d'image sur la tuile** : réutiliser la logique existante, pas de duplication ; annonces et erreurs `role="alert"` conservées.
- **Maquette inaccessible** : défauts ci-dessus ; écarts consignés.
- **Images de proportions variées** : hauteur fixe + `object-cover` + `lazy`.

## 8. Étapes de commit (phase C)

1. `✨ feat(domain)` : `groupGoalsByDomain` + tests.
2. `✨ feat(web)` : `ProgressBar`, `GoalVisual`, `ViewToggle`, i18n + tests ; `GoalTile` utilise `ProgressBar`.
3. `✨ feat(web)` : `view-preference` + liste blanche du scan + tests.
4. `✨ feat(web)` : `GoalCard`/`GoalBoard`/`GoalRow`/`GoalList`, intégration dans `GoalsSection`.
5. `✅ test(web)` : compléments `GoalsSection.test.tsx` ; `✅ test(e2e)`.
