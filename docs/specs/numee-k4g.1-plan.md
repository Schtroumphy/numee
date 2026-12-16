# numee-k4g.1 · Plan technique : domaine de charge

Spec : `numee-k4g.1.md` · Brief : `numee-k4g.1-brief.md` · ADR : `docs/adr/0010-domaine-charge.md`. Pas de web ni d'API dans cette tâche. Aucune dépendance runtime ajoutée.

## 1. Étapes (un commit gitmoji chacune, `Refs: numee-k4g.1`, types valides : config, feat, test, docs, deps)

Chaque étape « feat » est suivie de son commit `✅ test(domain)` (testeur, en parallèle, contre les signatures du §3). Les messages ci-dessous sont les en-têtes (≤ 72 caractères).

| #   | En-tête                                                                 | Fichiers                                                                                                                                           |
| --- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | `📝 docs(adr): ADR 0010 domaine de charge et plan technique`            | `docs/adr/0010-domaine-charge.md`, `docs/specs/numee-k4g.1-plan.md`                                                                                |
| 1   | `🔧 config(lint): isoler packages/domain (imports, horloge, aléa)`      | `tools/eslint/domain-isolation.mjs` (nouveau), `eslint.config.mjs`, test `tools/eslint/domain-isolation.test.mjs`                                  |
| 2   | `✨ feat(domain): erreurs, types et dates calendaires de la charge`     | `packages/domain/src/load/{errors,types,dates}.ts`, tests `dates.test.ts`, `errors.test.ts`                                                        |
| 3   | `✨ feat(domain): points d'un élément et des événements externes`       | `load/points.ts`, `points.test.ts`                                                                                                                 |
| 4   | `✨ feat(domain): capacité hebdomadaire, niveau et pourcentage`         | `load/capacity.ts`, `load/level.ts`, tests associés                                                                                                |
| 5   | `✨ feat(domain): score et détail de charge d'une semaine`              | `load/week.ts`, `week.test.ts`                                                                                                                     |
| 6   | `✨ feat(domain): alerte d'enchaînement de semaines rouges`             | `load/streak.ts`, `streak.test.ts`                                                                                                                 |
| 7   | `✨ feat(domain): semaine d'arrivée proposée pour un déplacement`       | `load/move.ts`, `move.test.ts`                                                                                                                     |
| 8   | `✅ test(domain): scénarios CA1 à CA8, monotonie, idempotence, surface` | `load/scenarios.test.ts`, `load/properties.test.ts`, `load/index.ts`, `src/index.ts` (+ `export * from './load/index.js'`), `src/index.test.ts`    |
| 9   | `🔧 config(domain): exiger 100 % de couverture sur src/load`            | `packages/domain/vitest.config.ts` (seuil par glob `'src/load/**'`, global 90 inchangé)                                                            |
| 10  | `✅ test(shared): clés loadPoints du schéma égales à LOAD_ITEM_TYPES`   | `packages/shared/package.json` (devDependency `"@numee/domain": "workspace:*"`), `pnpm-lock.yaml`, `packages/shared/src/load-types-parity.test.ts` |

Remarque : `load/index.ts` et la réexportation depuis `src/index.ts` sont créés à l'étape 2 (export des symboles existants) et complétés à chaque étape ; l'étape 8 ne fait que figer la surface par `index.test.ts`. Lint, typecheck et `pnpm test` doivent passer à chaque commit.

### Détail des tests d'outillage (étape 1)

`tools/eslint/domain-isolation.mjs` exporte `domainIsolationConfig` (objet flat config : `files: ['packages/domain/src/**/*.ts']`, `ignores: ['**/*.test.ts']`, règles `no-restricted-imports` avec patterns `@numee/*`, `drizzle-orm`, `drizzle-orm/*`, `zod`, `react`, `react/*`, `react-dom*`, `node:*`, et `@typescript-eslint/no-restricted-imports: off` comme le bloc des routes ; `no-restricted-globals` : `Date`, `Intl`, `performance`, `crypto`, `process`, `setTimeout`, `setInterval` ; `no-restricted-syntax` : `MemberExpression[object.name='Math'][property.name='random']`). `eslint.config.mjs` l'importe, placé après les presets et avant `prettier`.

Le test (`vitest run tools`, via l'API `ESLint` avec `overrideConfigFile: true`, `overrideConfig: [{ languageOptions: { parser: tseslint.parser } }, domainIsolationConfig]`, `lintText(code, { filePath: 'packages/domain/src/load/x.ts' })`) prouve qu'il **échoue** (au moins une erreur du bon `ruleId`) pour : `import x from '@numee/db'`, `'@numee/shared'`, `'zod'`, `'drizzle-orm'`, `'node:fs'`, `'react'` ; `new Date()`, `Date.now()`, `Intl.DateTimeFormat()`, `Math.random()`, `performance.now()`, `crypto.randomUUID()`. Et qu'il **passe** pour : `import { a } from './dates.js'` et un type seul. Un même code sous `packages/domain/src/load/x.test.ts` et sous `packages/shared/src/x.ts` n'est pas signalé (exemptions).

## 2. Arborescence

```
packages/domain/src/load/
  errors.ts    LoadInputError, LoadInputErrorCode
  types.ts     types d'entrée/sortie, constantes
  dates.ts     parseCalendarDate, isoWeekday, daysBetween, parseInstantMs
  points.ts    externalEventPoints, itemPoints, defaultPointsFor
  capacity.ts  computeWeekCapacity
  level.ts     levelFor, fillRatio, compareFill
  week.ts      computeWeekLoad
  streak.ts    findRedChainAlerts, crossedIntoRed
  move.ts      proposeMove
  index.ts     réexport de la surface publique (liste explicite, §3)
```

Imports internes avec extension `.js`, TypeScript strict (`exactOptionalPropertyTypes` : ne jamais affecter `undefined` à une propriété optionnelle). Entrées `readonly`, jamais mutées (testé par `Object.freeze` profond des entrées). Aucune propriété `undefined` dans les sorties.

## 3. Signatures exactes

### 3.1 `errors.ts`

```ts
export type LoadInputErrorCode =
  | 'invalid-date' // chaîne qui n'est pas une date calendaire YYYY-MM-DD réelle
  | 'invalid-instant' // instant ISO mal formé ou hors bornes
  | 'invalid-duration' // endsAt < startsAt
  | 'invalid-threshold' // seuil non entier sûr > 0
  | 'invalid-points' // points non entier sûr >= 0
  | 'invalid-weekday' // workingWeekdays contient autre chose qu'un entier 1..7
  | 'unordered-weeks' // suite de semaines non strictement croissante (doublons inclus)
  | 'duplicate-week' // proposeMove : deux semaines avec le même weekStart
  | 'invalid-capacity' // WeekCapacity incohérente (jours non entiers, availableDays > workingDays, value fausse)
  | 'invalid-item' // élément de charge de type ou de nature (kind) inconnu
  | 'invalid-week-days' // weekDays : dates en doublon ou étalées sur plus de 7 jours
  | 'unsafe-arithmetic'; // un produit ou une somme entière dépasse Number.MAX_SAFE_INTEGER

/** Entrée invalide du calcul de charge : erreur de programmation, pas un cas métier. */
export class LoadInputError extends Error {
  readonly code: LoadInputErrorCode;
  /** Valeur fautive (affichage/diagnostic), jamais interprétée. */
  readonly detail: string;
  constructor(code: LoadInputErrorCode, detail: string);
}
// name === 'LoadInputError' ; message = `${code}: ${detail}` ; instanceof Error et LoadInputError.
```

### 3.2 `types.ts`

```ts
import type { LoadItemType } from '../settings.js';

/** Date calendaire sans fuseau, `YYYY-MM-DD` (ex. '2026-12-16'). */
export type CalendarDate = string;
/** Instant ISO 8601 : `YYYY-MM-DDTHH:mm[:ss[.SSS]]` suivi de `Z` ou `±HH:MM`. */
export type IsoInstant = string;
/** Jour ISO : 1 = lundi … 7 = dimanche. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const LOAD_LEVELS = ['green', 'amber', 'red'] as const;
export type LoadLevel = (typeof LOAD_LEVELS)[number];

/** Lun-ven. Gelé. */
export const DEFAULT_WORKING_WEEKDAYS: readonly IsoWeekday[]; // [1,2,3,4,5]
/** Un point par tranche de 2 h entamée. */
export const EXTERNAL_EVENT_SLOT_MINUTES = 120;
/** Ambre dès 70 % de la capacité (inclus). */
export const AMBER_FROM_PERCENT = 70;
/** Rouge au-delà de 100 % de la capacité (100 % exactement reste ambre). */
export const RED_ABOVE_PERCENT = 100;

export interface PersonalLoadItem {
  kind: 'personal';
  id: string;
  type: LoadItemType;
  /** Points portés par l'élément (0 à 5 validé à la saisie ; le domaine exige seulement un entier >= 0). */
  points: number;
}
export interface ExternalLoadItem {
  kind: 'external';
  id: string;
  startsAt: IsoInstant;
  endsAt: IsoInstant;
}
export type LoadItem = PersonalLoadItem | ExternalLoadItem;

export interface WeekCapacityInput {
  /** Dates de la semaine (typiquement 7) : distinctes, dans une fenêtre de 7 jours (sinon 'invalid-week-days') ; ordre libre. */
  weekDays: readonly CalendarDate[];
  /** Jours off de l'utilisatrice. Tout jour absent de weekDays ou non ouvré est sans effet. */
  daysOff: readonly CalendarDate[];
  /** Défaut : DEFAULT_WORKING_WEEKDAYS. Doublons dédupliqués. */
  workingWeekdays?: readonly IsoWeekday[];
  /** Seuil de charge (entier > 0). */
  threshold: number;
}

export interface WeekCapacity {
  threshold: number;
  /** Jours de weekDays dont le jour ISO est ouvré (dédupliqués). */
  workingDays: number;
  /** Jours ouvrés non off. 0 <= availableDays <= workingDays. */
  availableDays: number;
  /** threshold * availableDays / workingDays, non arrondi ; 0 si workingDays === 0. */
  value: number;
}

export type LoadReason =
  | { code: 'no-working-day' } // workingDays === 0
  | { code: 'all-days-off' } // workingDays > 0 et availableDays === 0
  | { code: 'day-off'; date: CalendarDate } // un par jour off ouvré de la semaine, triés par date croissante
  | { code: 'zero-point-item'; itemId: string }; // un par élément à 0 point, dans l'ordre d'entrée

export interface WeekLoadInput extends WeekCapacityInput {
  /** Éléments de la semaine uniquement (ni frigo, ni non placés). */
  items: readonly LoadItem[];
}

export interface WeekLoad {
  /** personalPoints + externalPoints. */
  points: number;
  personalPoints: number;
  externalPoints: number;
  /** Points des éléments perso par type (les 4 clés de LOAD_ITEM_TYPES toujours présentes, 0 par défaut). */
  byType: Record<LoadItemType, number>;
  capacity: WeekCapacity;
  /** points / capacity.value non arrondi ; null si capacity.value === 0. Informatif : ne décide jamais du niveau. */
  ratio: number | null;
  level: LoadLevel;
  /** Ordre : no-working-day | all-days-off d'abord, puis day-off (par date), puis zero-point-item. */
  reasons: readonly LoadReason[];
}

export interface WeekLevel {
  /** Premier jour de la semaine. */
  weekStart: CalendarDate;
  level: LoadLevel;
}
export interface RedChainAlert {
  /** Semaine rouge portant l'alerte (seconde de la paire). */
  weekStart: CalendarDate;
  /** Semaine rouge adjacente qui la précède. */
  previousWeekStart: CalendarDate;
}

export interface MonthWeek {
  weekStart: CalendarDate;
  points: number;
  capacity: WeekCapacity;
}
export interface MoveProposal {
  /** Semaine d'arrivée proposée. */
  toWeekStart: CalendarDate;
  /** Pourcentage de remplissage de la semaine d'arrivée (null si capacité 0). Informatif. */
  fillRatio: number | null;
  /** Niveau actuel de la semaine d'arrivée. */
  level: LoadLevel;
}
```

### 3.3 `dates.ts` (interne, non réexporté par `load/index.ts`)

```ts
/** Valide `YYYY-MM-DD` (année 0001-9999, mois/jour réels, bissextiles) et retourne le nombre de jours depuis 1970-01-01. @throws LoadInputError 'invalid-date' */
export function parseCalendarDate(date: CalendarDate): number;
/** Jour ISO (1 = lundi … 7 = dimanche) d'une date calendaire. @throws 'invalid-date' */
export function isoWeekday(date: CalendarDate): IsoWeekday;
/** Jours entiers de `from` à `to` (positif si to > from). Exporté par dates.ts pour les tests et usages internes ; absent de l'export public (ADR 0010 §12). @throws 'invalid-date' */
export function daysBetween(from: CalendarDate, to: CalendarDate): number;
/** Instant ISO -> millisecondes depuis l'époque, par calcul entier (sans Date). Exige T, minutes, et Z ou ±HH:MM / ±HHMM (−12:00 à +14:00) ; secondes 00-59 ; fraction 1 à 9 chiffres tronquée à la ms. 24:00 refusé. @throws 'invalid-instant' */
export function parseInstantMs(instant: IsoInstant): number;
```

### 3.4 `points.ts`

```ts
/**
 * Points d'un événement externe : 1 par tranche de 2 h entamée, calculé en entiers (ms).
 * 0 min -> 0 ; 1 min -> 1 ; 2 h -> 1 ; 2 h 00 min 01 s -> 2 ; 4 h -> 2 ; 4 h 01 -> 3 ; 6 h -> 3.
 * Indépendant du fuseau (différence d'instants) et du changement d'heure.
 * @throws LoadInputError 'invalid-instant' (format), 'invalid-duration' (endsAt < startsAt)
 */
export function externalEventPoints(startsAt: IsoInstant, endsAt: IsoInstant): number;

/**
 * Points d'un élément : perso = points portés tels quels (le type n'influe pas) ; externe = externalEventPoints.
 * @throws LoadInputError 'invalid-points' (perso : non entier sûr ou < 0) + erreurs d'externalEventPoints
 */
export function itemPoints(item: LoadItem): number;

/** Pré-remplissage d'un formulaire : points par défaut du type (jamais utilisé par le calcul de charge). */
export function defaultPointsFor(type: LoadItemType, loadPoints: LoadPoints): number;
```

### 3.5 `capacity.ts`

```ts
/**
 * Capacité d'une semaine = seuil × (jours ouvrés non off ÷ jours ouvrés), non arrondie.
 * workingDays 0 ou availableDays 0 -> value 0 (pas de division par zéro).
 * Exemples (seuil 12) : 5 ouvrés/0 off -> 12 ; 5/1 off -> 9,6 ; 3 ouvrés/1 off -> 8 ; 5/5 off -> 0.
 * @throws LoadInputError 'invalid-threshold' | 'invalid-date' | 'invalid-weekday'
 */
export function computeWeekCapacity(input: WeekCapacityInput): WeekCapacity;
```

### 3.6 `level.ts`

```ts
/**
 * Niveau par comparaison en ENTIERS (jamais de flottant) :
 * capacité nulle : points === 0 ? 'green' : 'red' ;
 * sinon green ⇔ 100·p·W < 70·T·A ; red ⇔ p·W > T·A ; amber sinon.
 * Bornes : exactement 70 % -> amber ; exactement 100 % -> amber ; au-delà -> red.
 * @throws LoadInputError 'invalid-points' | 'unsafe-arithmetic'
 */
export function levelFor(points: number, capacity: WeekCapacity): LoadLevel;

/** points / capacity.value non arrondi, null si capacity.value === 0. @throws 'invalid-points' */
export function fillRatio(points: number, capacity: WeekCapacity): number | null;

/**
 * Compare le remplissage de deux semaines (négatif si `a` est plus légère, 0 si égales, positif sinon),
 * par produits croisés entiers. Capacité nulle : score 0 = 0 % ; score > 0 = plus chargée que toute capacité non nulle,
 * deux capacités nulles à score > 0 sont égales.
 */
export function compareFill(
  a: { points: number; capacity: WeekCapacity },
  b: { points: number; capacity: WeekCapacity },
): number;
```

### 3.7 `week.ts`

```ts
/**
 * Score, capacité, ratio, niveau et raisons d'une semaine. Pure, déterministe, n'altère pas ses entrées.
 * Les éléments sur un jour off gardent leurs points. Idempotente (mêmes entrées -> mêmes sorties).
 * Résultat sérialisable en JSON (aucun NaN/Infinity/undefined).
 * @throws LoadInputError (voir types d'erreurs des fonctions appelées)
 */
export function computeWeekLoad(input: WeekLoadInput): WeekLoad;
```

### 3.8 `streak.ts`

```ts
/**
 * Alertes d'enchaînement : une alerte par semaine rouge dont la semaine adjacente précédente
 * (weekStart exactement 7 jours avant) est présente et rouge. Une semaine absente casse la chaîne.
 * Exemples : [R,R] -> alerte sur la 2e ; [R,R,R] -> 2e et 3e ; [R,R,V,R,R] -> 2e et 5e ; [R,V,R], [R], [A,R], [R,A] -> aucune.
 * Résultat trié par weekStart croissant. Suite vide -> [].
 * PRÉCONDITION (appelants k4g.7, k6b.6) : trier par weekStart croissant (un lundi par semaine) AVANT l'appel ; une suite non ordonnée est rejetée, jamais réordonnée.
 * @throws LoadInputError 'unordered-weeks' (non strictement croissant, doublon inclus) | 'invalid-date'
 */
export function findRedChainAlerts(weeks: readonly WeekLevel[]): readonly RedChainAlert[];

/** Vrai si le niveau passe à rouge (before !== 'red' && after === 'red') : message non bloquant de k4g.7. */
export function crossedIntoRed(before: LoadLevel, after: LoadLevel): boolean;
```

### 3.9 `move.ts`

```ts
/**
 * Semaine d'arrivée proposée pour l'alerte portée par `alertWeekStart` : semaine la plus légère
 * (plus faible pourcentage de remplissage via compareFill) parmi `monthWeeks`, la semaine en alerte exclue.
 * Égalité : plus proche en jours de la semaine en alerte, puis weekStart le plus tôt.
 * Les semaines toutes rouges : la plus légère est quand même proposée. Aucune autre semaine -> null.
 * `alertWeekStart` peut être absent de `monthWeeks`. Pur, ne mute pas l'entrée.
 * @throws LoadInputError 'duplicate-week' | 'invalid-date' | 'invalid-points'
 */
export function proposeMove(
  alertWeekStart: CalendarDate,
  monthWeeks: readonly MonthWeek[],
): MoveProposal | null;
```

### 3.10 `load/index.ts` (surface publique, liste explicite)

Types : `CalendarDate, IsoInstant, IsoWeekday, LoadLevel, PersonalLoadItem, ExternalLoadItem, LoadItem, WeekCapacityInput, WeekCapacity, LoadReason, WeekLoadInput, WeekLoad, WeekLevel, RedChainAlert, MonthWeek, MoveProposal, LoadInputErrorCode`.
Valeurs : `LOAD_LEVELS, DEFAULT_WORKING_WEEKDAYS, EXTERNAL_EVENT_SLOT_MINUTES, AMBER_FROM_PERCENT, RED_ABOVE_PERCENT, LoadInputError, externalEventPoints, itemPoints, defaultPointsFor, computeWeekCapacity, levelFor, fillRatio, compareFill, computeWeekLoad, findRedChainAlerts, crossedIntoRed, proposeMove`.
`dates.ts` n'est pas exporté (testé en direct). `src/index.test.ts` fige cette liste (`Object.keys` triées des exports valeur).

## 4. Tests attendus (testeur)

- Couverture : global 90 % conservé ; `src/load/**` à 100 % lignes/branches/fonctions/instructions (étape 9). Tests sans dépendance nouvelle ; propriétés par tables de cas déterministes et boucles exhaustives.
- `dates` : bissextiles (2024-02-29 oui, 2100-02-29 non), mois/jours invalides, formats (`2026-1-1`, espaces, `2026-12-16T00:00`), jour ISO connu (2026-12-16 = mercredi, 2026-12-14 = lundi, 2026-12-20 = dimanche), enjambement d'année, instants avec `Z`/offset/fraction, `24:00`, secondes 60, instants sans décalage refusés.
- `points` : table CA1 (0 min, 1 min, 1 h, 2 h, 2 h 01, 4 h, 4 h 01, 6 h), secondes (2 h 00 min 01 s = 2), offsets différents pour un même instant, nuit du changement d'heure (durée réelle), fin < début → `invalid-duration`, instant invalide, points perso 0 à 5 tels quels quel que soit le type, négatif/décimal/NaN/Infinity → `invalid-points`.
- `capacity` : CA3 (12, 9,6, 8, 0), week-end jours off sans effet, jour off hors semaine ignoré, doublons de daysOff dédupliqués, doublon ou fenêtre > 7 jours dans weekDays → `invalid-week-days`, `workingWeekdays` personnalisé (ex. lun-sam, `[]` → 0 ouvré), seuil 0/-1/1,5/NaN → `invalid-threshold`, semaine vide.
- `level` : CA5 complet aux trois jeux de capacités (100, 12, 9,6) autour de 69/70/100/101 %, CA6 (capacité 0 : score 0 vert, > 0 rouge, `ratio` null), `compareFill` (symétrie, transitivité sur un jeu, zéro-capacité), garde `unsafe-arithmetic` (valeurs géantes), absence de dépendance au ratio flottant (cas 6,72 / 9,6).
- `week` : CA2 (1+2+0+0+2 = 5, `byType` complet, `externalPoints` 2), semaine vide = 0, CA4 (seuil 20 → 50 % vert, seuil 8 → 125 % rouge, seuil 12 défaut), `reasons` (ordre, `day-off` triés, `zero-point-item`, `no-working-day`, `all-days-off`), élément sur un jour off garde ses points, entrées gelées profondément non mutées, `JSON.parse(JSON.stringify(x))` égal à `x`.
- `streak` : les 7 exemples CA7 + cas non adjacent (trou de 14 jours), enjambement de mois et d'année, suite vide, doublon ou ordre décroissant → `unordered-weeks`, `crossedIntoRed` (9 combinaisons).
- `move` : CA8 (plus légère, égalité → proximité → plus tôt, alerte exclue même si la plus légère, toutes rouges → la plus légère, aucune autre → `null`, alerte absente de la liste, capacité nulle à 0 point = 0 %, > 0 = plus chargée, doublon de semaine → `duplicate-week`).
- Propriétés déterministes (`properties.test.ts`) : monotonie (pour p de 0 à 40 et plusieurs capacités, `levelFor` est croissant green ≤ amber ≤ red, et ajouter un élément ne diminue jamais le niveau) ; idempotence (deux appels identiques, deepEqual) ; indépendance à l'ordre des éléments, `weekDays`, `daysOff` ; capacité croissante avec les jours disponibles ; niveau décroissant en gravité quand le seuil augmente.
- `src/index.test.ts` : surface publique et réexport depuis `src/index.ts` (settings + load).
- Outillage (étape 1) et parité `loadPoints` (étape 10, `Object.keys(userSettingsSchema.shape.loadPoints.shape)` triées = `[...LOAD_ITEM_TYPES]` triées ; vérifier le chemin exact du schéma à l'implémentation, `updateUserSettingsSchema` étant partiel).

## 5. CA → étape → vérification

| CA                                                                | Étape(s)    | Vérification                                                                                             |
| ----------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| CA1 points d'un élément                                           | 3           | `points.test.ts` (table de durées, perso 0 à 5 quel que soit le type)                                    |
| CA2 score d'une semaine                                           | 5           | `week.test.ts` (cas 1+2+0+0+2 = 5, semaine vide = 0) ; `scenarios.test.ts` (8)                           |
| CA3 capacité et jours off                                         | 4           | `capacity.test.ts` (12 / 9,6 / 8 / 0, jour off sans point)                                               |
| CA4 seuil propre                                                  | 4, 5        | `week.test.ts` (seuil 20 → 50 % vert ; seuil 8 → 125 % rouge ; défaut 12 depuis `DEFAULT_USER_SETTINGS`) |
| CA5 niveaux et bornes                                             | 4           | `level.test.ts` (69/70/100/101 ; 8/9/12/13 ; 6/7/9/10 ; ratio non arrondi exposé)                        |
| CA6 capacité nulle                                                | 4, 5        | `level.test.ts` + `week.test.ts` (vert si 0, rouge sinon, `ratio` null, JSON sans NaN/Infinity)          |
| CA7 alerte d'enchaînement                                         | 6           | `streak.test.ts` (7 exemples + semaine absente)                                                          |
| CA8 proposition de déplacement                                    | 7           | `move.test.ts` (plus légère, égalités, exclusion, toutes rouges, aucune autre)                           |
| Transverse : isolation, 90 % / 100 % couverture, dérive des types | 1, 9, 10, 8 | test outillage ESLint, seuil vitest `src/load/**`, test de parité shared, `properties.test.ts`           |

Non-régression : `pnpm check` (typecheck, lint, format, tests des outils), `pnpm test`, puis `pnpm ci:local --sans-e2e` en fin de build.

## 6. Risques

- **Seuil de couverture par glob** : la syntaxe `thresholds['src/load/**']` doit être vérifiée avec Vitest 5.1 (sinon repli : seuils ajustés après mesure, ou test qui échoue sur un fichier non couvert, note dans l'incrément). Les fichiers de test exclus du calcul, `src/index.ts` aussi (d'où `index.test.ts` seulement pour la surface).
- **Test ESLint dans `tools/`** : l'API `ESLint` avec `overrideConfigFile: true` doit résoudre `typescript-eslint` depuis la racine ; le bloc doit rester en `files` relatifs à la racine du dépôt (`cwd`). Vérifier que le test échoue sans le bloc (mutation manuelle) avant de commiter. Le bloc doit venir après `tseslint.configs.recommendedTypeChecked` pour ne pas être surchargé.
- **`no-restricted-globals: Date`** peut aussi signaler un type `Date` : sans objet, aucune date n'est utilisée. Si un faux positif apparaît sur un nom local, utiliser un nom différent plutôt qu'une dérogation.
- **Dérive de types** : la devDependency `shared → domain` modifie `pnpm-lock.yaml` (lien de workspace) ; `shared` reste sans dépendance runtime vers `domain`. Si le lien pose problème, repli : test de parité placé dans `packages/db` (déjà dépendant de domain) importé de `@numee/shared` après ajout d'une devDependency, sinon note de risque uniquement.
- **Limites métier consignées** (à reprendre dans la doc vivante) : événement externe multi-jours rattaché à la semaine de son début ; événement « toute la journée » ou sans fin traité par l'appelant ; `workingWeekdays` non persisté (lun-ven par défaut) ; fuseau et découpage en semaines/mois hors domaine (dates déjà converties) ; points > 5 non refusés (validation en amont).
- **Arithmétique entière** : produits `p·W·T·A` sûrs pour le seuil ≤ 32 767 ; garde `Number.isSafeInteger` explicite → `unsafe-arithmetic`.
- **Exceptions vs affichage** : un appelant (web) qui laisse remonter une `LoadInputError` casse l'écran ; la validation Zod aux frontières doit précéder (k6b.6/k4g.7).
- **Parité des fuseaux** : `parseInstantMs` n'accepte que Z ou décalage explicite ; un instant « local » sans décalage est refusé volontairement.
- Les fichiers modifiés hors périmètre (`.beads/issues.jsonl`, `AGENTS.md`) ne sont pas touchés.
