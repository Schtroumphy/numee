# Brief de contexte — numee-k4g.1 : score de charge (domaine, PRD §5.1)

Branche : `feature/numee-k4g.1-score-charge` · Epic k4g (Semaine P2) · Dépend de rgv.7 (squelette domaine/shared, fait) · Débloque : k6b.6 (semaines du mois colorées), k4g.7 (jauge et alertes). Aucun code de charge n'existe encore.

## 1. Existant

### packages/domain

- Fichiers : `package.json`, `tsconfig.json`, `vitest.config.ts`, `src/index.ts`, `src/settings.ts`, `src/settings.test.ts`.
- `package.json` : `@numee/domain`, ESM, `main`/`types`/`exports["."]` = `./src/index.ts` (**source TS exportée directement, pas de build**). Aucune dépendance runtime (zéro `dependencies`). Scripts : `typecheck` (`tsc --noEmit`), `test` (`vitest run --coverage`).
- `tsconfig.json` : étend `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `moduleResolution: Bundler`, lib ES2023). `include: ["src", "vitest.config.ts"]`. Pas de lib DOM ni types Node.
- `vitest.config.ts` : `include: src/**/*.test.ts`, coverage v8, `include: src/**/*.ts`, **exclude : `*.test.ts` et `src/index.ts`**, seuils **lines/statements/functions/branches = 90** (échec de `vitest run --coverage` sous le seuil, donc de `pnpm test`). Pas de seuil par fichier.
- `src/index.ts` = `export * from './settings.js';` (imports internes avec extension `.js`). Tout nouveau module doit être réexporté ici.
- `src/settings.ts` : `LOAD_ITEM_TYPES = ['appointment','outing','todo','sport'] as const`, `LoadItemType`, `LoadPoints = Record<LoadItemType, number>`, `UserSettingsDefaults` (timezone, weekStart 1-7, reviewDay 1-7, loadThreshold, loadPoints), `DEFAULT_USER_SETTINGS` gelé : Europe/Paris, 1, 7, seuil 12, 1 point par type.
  - Écart à noter : PRD §8.4 liste les types d'`items` (todo, wish, sport, outing, chore) ; `LOAD_ITEM_TYPES` (appointment, outing, todo, sport) est celui des réglages. `wish` et `chore` n'ont pas de points par défaut ; `wish` au frigo ne compte pas ; « événement externe » n'est pas dans `LoadItemType` (règle à part : tranches de 2 h).

### packages/shared (Zod, `src/settings.ts`)

- `userSettingsSchema` (sortie API) et `updateUserSettingsSchema` (`.partial().strict()`) : `timezone` (IANA validé via `Intl`), `weekStart`/`reviewDay` entiers 1-7, `loadThreshold` entier > 0 et ≤ 32767, `loadPoints` `{appointment, outing, todo, sport}` entiers 0-5. Constantes `LOAD_THRESHOLD_MAX`, `LOAD_POINTS_MAX = 5`. `shared` ne dépend pas de `domain` (types dupliqués côté Zod ; les clés de `loadPoints` sont redéclarées à la main : risque de dérive si on ajoute un type).
- Il n'existe **pas** de schéma Zod pour des éléments/placements/jours off : ils viendront avec leurs tâches. Le domaine ne doit pas importer Zod (aucune dépendance).

### Consommation du domaine

- Dépendants déclarés : `packages/db` seulement (`user-settings.ts` pour `LoadPoints`/défauts, `seed.ts`). **`apps/web` et `apps/api` ne déclarent pas `@numee/domain`** : il faudra `"@numee/domain": "workspace:*"` (comme `db`) quand k4g.7/k6b.6 le consommeront. Pas d'alias : résolution par workspace + `exports` pointant sur la source TS (Vite/tsx lisent le TS directement).

### Lint (`eslint.config.mjs`)

- Aucune règle `no-restricted-imports` pour `packages/domain` : seules existent celle des routes API (pas de `drizzle-orm`/`@numee/db`) et les règles web (JSX littéraux, couleurs). **L'isolation du domaine (ni db, ni web, ni api, ni horloge/aléatoire) n'est pas encore appliquée** ; elle tient seulement parce que `domain` n'a aucune dépendance. Proposition : ajouter un bloc `files: ['packages/domain/src/**/*.ts']`, `ignores: *.test.ts`, avec `no-restricted-imports` (`@numee/db`, `@numee/shared`, `@numee/api`, `@numee/web`, `drizzle-orm`, `zod`, `react*`, `node:*`) et `no-restricted-syntax`/`no-restricted-globals` pour `Date.now`, `new Date()` sans argument, `Math.random`, `crypto.randomUUID`, `performance`. Les tests restent libres.

### PRD

- §5.1 : points par élément réglés à la création (0-5, défaut du type, modifiables ensuite) ; événement externe = 1 point par tranche de 2 h **arrondie au supérieur** ; élément à 0 point ignoré ; **capacité = seuil × (jours ouvrés non off / jours ouvrés)** ; niveaux : vert < 70 % de la capacité, ambre 70 % à 100 % (bornes incluses), rouge > 100 % ; seuil 12 ; alerte : deux semaines rouges d'affilée → proposition de déplacer l'élément le moins prioritaire vers la semaine la plus légère du mois (accepter/ignorer) ; charge prévue figée au début de la semaine, réelle calculée au bilan.
- Glossaire : Charge, Jour off (réduit la capacité), Frigo (hors charge), Placement. §5.5 : dates en UTC en base, fuseau dans les réglages, semaines ISO, lundi par défaut réglable. §8.4 : `placements(item_id, date, start_time, end_time)`, `days_off(date, label)`, `external_events(starts_at, ends_at, all_day)`, `items.load_points`.
- Le PRD ne définit pas « jours ouvrés » (lun-ven ? réglable ?). Aucun réglage `workingDays` n'existe dans `user_settings`.

## 2. Ce que les tâches aval consommeront

- **k6b.6** (mois) : pour chaque semaine du mois, niveau (couleur) recalculé en direct à chaque placement. Besoin : calcul **par semaine sur plusieurs semaines**, appel synchrone côté client, résultat à niveau discret (vert/ambre/rouge) mappé sur des tokens de thème par le web (le domaine ne connaît ni couleur ni texte).
- **k4g.7** (jauge) : pastille « Légère » / « Presque chargée » / « Chargée » (libellés côté web, i18n) ; message non bloquant **au passage** au rouge (donc comparer avant/après ajout : il faut pouvoir calculer deux états ou exposer une fonction « transition ») ; alerte de deux semaines rouges d'affilée ; **charge prévue figée en début de semaine** (le domaine calcule, la persistance et le figeage sont hors domaine, dans `reviews.load_planned`) ; jauge a besoin de points, capacité, ratio. Débloque aussi k4g.9 (bilan : prévue vs réelle) et 1n7.5 (couleur des semaines passées, réglage du seuil).
- Conséquences pour l'API : entrées JSON-sérialisables (usable côté API et web, éventuellement en cache TanStack Query), aucune dépendance à `Date` implicite, sortie détaillée (pas un simple nombre) pour afficher la jauge et expliquer.

## 3. Options de modélisation

### Entrées

- Élément : `{ id, type: LoadItemType | 'external', points: number }` (points déjà fixés sur l'élément, §5.1) ; zéro point ignoré. Pas de calcul de défaut dans le calcul (le défaut sert à la création : fonction séparée `defaultPoints(type, loadPoints)`).
- Événement externe : `{ id, startsAt, endsAt, allDay }` ; points = `ceil(durée_min / 120)`. Option A : le domaine reçoit des instants ISO UTC (`'2026-12-16T09:00:00Z'`) et calcule la durée par différence (indépendant du fuseau). Option B : le web/API fournit `durationMinutes`. **Recommandé : A**, durée = différence d'instants, sans fuseau. Cas `allDay` : durée indéfinie (24 h = 12 points ?) → à trancher (voir questions) ; défaut proposé : un événement « toute la journée » compte 0 ou plafonné, à confirmer.
- Jours : `weekDays: string[]` de 7 (ou moins) **dates calendaires `YYYY-MM-DD`** sans fuseau ; `daysOff: string[]` (mêmes dates) ; `workingWeekdays: number[]` (1-7, défaut `[1,2,3,4,5]`). Le web/API convertit les instants en jour calendaire dans le fuseau de l'utilisateur **avant** d'appeler le domaine ; le domaine ne manipule jamais de fuseau (déterminisme, pas d'`Intl`).
- Seuil : `threshold: number` en paramètre (réglage utilisateur) ; le domaine ne lit pas les réglages.
- Jours ouvrés d'une semaine = jours de `weekDays` dont le weekday ISO est dans `workingWeekdays` ; jours ouvrés non off = ceux-là moins `daysOff`. Un jour off un week-end n'a aucun effet (non ouvré). Dédoublonner `daysOff`.

### Sortie (`WeekLoad`)

`{ points, byType, externalPoints, workingDays, availableDays, capacity, ratio, level: 'green'|'amber'|'red', reasons }`. `reasons` = tableau de codes structurés (pas de texte : ex. `{kind:'day-off', date}`, `{kind:'no-working-day'}`, `{kind:'zero-points-ignored', id}`) pour que le web compose les libellés. `level` en codes anglais stables ; mapping vers libellés/tokens côté web.

### Fonctions

- `computeWeekLoad(input): WeekLoad` ; `levelFor(points, capacity)` ; `externalEventPoints(startsAt, endsAt)` ; `consecutiveRedWeeks(levels[])` ou `detectRedStreak(weeks: {weekStart, level}[]): boolean` ; `proposeMove(...)`: choisit l'élément le moins prioritaire d'une semaine rouge et la semaine la plus légère du mois (entrée : éléments avec `priority`/`isMonthPriority`, charges des semaines du mois ; sortie `{ itemId, toWeek } | null`). Option : livrer la proposition dans k4g.1 (la description beads l'inclut : « → proposition de déplacement »), recommandé car testable en pur.
- Passage au rouge : `crossedIntoRed(before, after)` ou le web compare deux `computeWeekLoad`. Recommandé : laisser le web comparer `level`, ou fournir un petit helper pur.

### Recommandation

Fichiers `src/load/{types,points,capacity,level,streak,suggest}.ts` + `index.ts` de `load`, réexport depuis `src/index.ts` ; types TS purs (pas de Zod dans le domaine ; les schémas d'entrée API viendront dans `shared` avec les tâches d'éléments). Ressource de tests : tables de cas.

## 4. Risques

- **Arrondis** : `ceil(minutes/120)` ; 120 min exactes = 1, 121 = 2 ; durée 0 ou négative (fin < début) → 0 point ou erreur ? Prévoir une garde.
- **Flottants** : seuil, points et capacité sont des entiers mais `seuil × (disponibles / ouvrés)` est fractionnaire (ex. 12×4/5 = 9,6). Comparer sans erreur d'arrondi : calculer `points × ouvrés` contre `seuil × disponibles × 0,7` en entiers (`points*10*ouvrés < 7*seuil*disponibles`) ; ne jamais comparer des flottants à `0.7`/`1.0` aux bornes. Exposer `capacity` non arrondie (ou arrondie à 1 décimale pour l'affichage uniquement).
- **Division par zéro** : zéro jour ouvré (réglage vide) ou tous les jours ouvrés off → capacité 0. Cas 0 ouvré : définir (capacité 0, ratio `null`/`Infinity` non sérialisable en JSON !, niveau : vert si 0 point, rouge sinon). Recommandé : `ratio: number | null` (jamais `Infinity`/`NaN`) + `reasons: no-working-day`. Attention : ouvrés = 0 divise le ratio disponibles/ouvrés ; formuler sans division (`seuil × disponibles / ouvrés` n'est calculé que si ouvrés > 0).
- **Fuseaux** : la limite « jour de la semaine » et « événement à cheval sur minuit » dépendent du fuseau : conversion hors domaine, dates calendaires en entrée. Événement multi-jours et rattachement à une semaine : décision à documenter (début de l'événement ?). Changement d'heure (DST) : la durée par différence d'instants reste exacte.
- **Semaine** : ISO lundi par défaut mais `weekStart` réglable ; le domaine reçoit les 7 dates déjà calculées, pas de logique de découpage de semaine (ou helper séparé). Semaines à cheval sur deux mois (k6b.6) : le découpage mensuel est hors scope.
- **Dérive des types** : `LoadItemType` (domaine) vs clés Zod `loadPoints` (shared) vs colonne json db ; ajouter un test de cohérence (déjà amorcé côté db).
- **Couverture** : seuil 90 % global ; viser ~100 % sur ce module (aux bornes 69,99/70/100/100,01 %), le seuil global ne protège pas un fichier faible.
- **Pureté** : aucune dépendance, pas de `Date.now()`/`new Date()` sans argument ; `new Date(iso)` est déterministe mais on peut parser en entiers pour éviter les surprises (`Date.parse` de formats ISO stricts, validation).

## 5. Questions pour le plan

1. Jours ouvrés : lun-ven fixe, ou réglage `workingDays` à ajouter (colonne + schéma shared, tâche séparée) ? Défaut proposé : lun-ven en paramètre du domaine, réglage plus tard.
2. Un jour off compte-t-il aussi pour les éléments déjà placés ce jour-là (leurs points restent) ? Défaut : oui, ils restent, seule la capacité baisse.
3. Événement externe « toute la journée » : points ? (0, 1, plafonné, 12 ?). Événement sur plusieurs jours / à cheval sur deux semaines : rattachement au jour de début ?
4. Type `wish`/`chore` du PRD §8.4 vs `LoadItemType` : le domaine accepte-t-il `points` seul (sans type) ou le type est-il requis pour `byType` ? Recommandé : type conservé pour le détail, points toujours fournis.
5. Seuils : bornes incluses (70 % exactement = ambre ; 100 % exactement = ambre) : confirmer la lecture « ambre de 70 % à 100 % ».
6. Capacité 0 (zéro jour ouvré non off) : niveau rouge si points > 0, vert sinon, ratio `null` : accepté ?
7. Proposition de déplacement : dans k4g.1 ou k4g.7 ? Critère « moins prioritaire » (non-priorité du mois d'abord, puis points ? plus récent ?) et « semaine la plus légère du mois » (ratio le plus bas, égalité → la plus proche ?). Quels éléments sont déplaçables (placés, non faits) ?
8. « Deux semaines rouges d'affilée » : semaines consécutives ISO (y compris à cheval sur deux mois ou années) ; les semaines sans donnée interrompent-elles la série ?
9. Ajout du bloc ESLint d'isolation du domaine dans cette tâche ? Recommandé oui (petit commit `🔧`), plus un ADR court seulement si l'on dévie de la stack (a priori non).
10. Forme de la sortie `reasons` et du niveau (codes anglais) : OK, libellés français uniquement côté web ?
