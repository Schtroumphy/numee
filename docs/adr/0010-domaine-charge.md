# ADR 0010 — Modélisation de la charge dans packages/domain

- **Statut** : accepté
- **Date** : 2026-12-16
- **Tâche** : numee-k4g.1

## Contexte

Le PRD §5.1 impose que le score de charge, la capacité, les niveaux et l'alerte d'enchaînement soient des **fonctions pures** du domaine, testées de façon exhaustive. Ce calcul sera appelé côté web (k6b.6 : semaines du mois recalculées à chaque placement, k4g.7 : jauge) et côté API (charge prévue figée, bilan). `packages/domain` n'a aucune dépendance runtime et n'est isolé par aucune règle de lint ; le PRD ne définit ni « jours ouvrés », ni le traitement d'une capacité nulle, ni les bornes exactes. Les 10 questions du brief (`docs/specs/numee-k4g.1-brief.md` §5) sont tranchées ci-dessous. Contraintes : fuseaux et DST hors du domaine, résultats sérialisables en JSON (cache TanStack Query, API), pas de flottant aux bornes.

## Décision

1. **Pureté et isolation.** Aucune horloge, aucun aléa, aucune I/O, aucune dépendance ajoutée. Le domaine n'utilise pas `Date` : dates calendaires `YYYY-MM-DD` et instants ISO analysés par un parseur strict maison (algorithme jours-depuis-époque en entiers). Un bloc ESLint `no-restricted-imports` / `no-restricted-globals` / `no-restricted-syntax` sur `packages/domain/src/**` (hors `*.test.ts`) interdit `@numee/*`, `drizzle-orm`, `zod`, `react*`, `node:*`, `Date`, `Intl`, `performance`, `crypto`, `process`, `setTimeout`/`setInterval`, `Math.random`. La configuration vit dans `tools/eslint/domain-isolation.mjs` (importée par `eslint.config.mjs`) pour qu'un test d'outillage prouve qu'elle échoue sur un cas fautif.
2. **Entrées JSON-sérialisables, discriminées par `kind`** : élément perso `{kind:'personal', id, type: LoadItemType, points}` (les points portés par l'élément font foi, jamais relus depuis `DEFAULT_USER_SETTINGS`) ; événement externe `{kind:'external', id, startsAt, endsAt}` (instants ISO UTC ou avec décalage ; durée par différence d'instants, exacte à travers un changement d'heure). Un événement « toute la journée » ou sans heure de fin est traité par l'appelant (hors domaine, limite documentée). `defaultPointsFor(type, loadPoints)` est fourni pour le pré-remplissage des formulaires seulement.
3. **Points d'un événement externe** : `ceil(durée / 2 h)` calculé en entiers (millisecondes) ; durée nulle → 0 point ; **durée négative ou instant invalide → `LoadInputError`** (erreur de programmation, pas un cas métier). Un événement multi-jours porte ses points totaux, rattachés à la semaine de **son début** (choisie par l'appelant ; limite : un événement à cheval sur deux semaines pèse entièrement sur la première).
4. **Jours ouvrés = donnée d'entrée** : `weekDays` (dates de la semaine), `daysOff`, `workingWeekdays` (défaut `DEFAULT_WORKING_WEEKDAYS` = lundi à vendredi, 1 à 7 ISO). Aucun réglage nouveau en base. Doublons dédupliqués ; un jour off hors `weekDays` ou non ouvré est sans effet. Un élément placé sur un jour off **garde ses points** ; seule la capacité baisse.
5. **Capacité** = `threshold × availableDays / workingDays`, **non arrondie** ; `workingDays = 0` ou `availableDays = 0` → capacité 0 (jamais de division par zéro). `threshold` doit être un entier sûr > 0, les points un entier sûr ≥ 0 (sinon `LoadInputError`).
6. **Niveaux en entiers, sans flottant** : avec `p` le score, `T` le seuil, `W` les jours ouvrés, `A` les jours disponibles : vert ⇔ `100·p·W < 70·T·A` ; rouge ⇔ `p·W > T·A` ; ambre sinon (70 % et 100 % inclus en ambre). Capacité 0 : vert si `p = 0`, rouge sinon. Les seuils 70 et 100 sont des constantes nommées. Le ratio exposé (`p·W/(T·A)`, non arrondi, `null` si capacité 0) est informatif et **ne sert jamais à décider** du niveau.
7. **Sorties en codes, pas en texte** : `level` ∈ `'green' | 'amber' | 'red'` ; `reasons` = tableau d'objets `{code, …}` ; libellés français et tokens de couleur uniquement côté web (k4g.7/k6b.6, ADR 0006).
8. **Alerte d'enchaînement** : fonction pure sur une suite de `{weekStart, level}` strictement croissante ; deux semaines sont adjacentes si leurs dates de début diffèrent de 7 jours exactement (une semaine absente casse la chaîne, y compris d'un mois ou d'une année à l'autre). Chaque semaine rouge précédée d'une semaine adjacente rouge porte une alerte.
9. **`proposeMove` dans cette tâche** : sur les semaines du mois, la plus faible en **pourcentage de remplissage** (comparaison par produits croisés en entiers ; capacité 0 + score 0 = 0 %, capacité 0 + score > 0 = plus chargée), égalités par proximité (jours) puis date la plus tôt, jamais la semaine en alerte ; `null` s'il n'y a aucune autre semaine. Le choix de l'élément à déplacer reste hors domaine (priorités §5.2).
10. **Dérive des types** : `LoadItemType` (domaine) et les clés `loadPoints` du schéma Zod (`packages/shared`) sont vérifiées égales par un test dans `packages/shared`, qui reçoit `@numee/domain` en **devDependency** de workspace (aucune dépendance runtime, pas de cycle : le domaine n'importe jamais shared).
11. **Couverture** : seuil global 90 % conservé, plus un seuil 100 % de branches/lignes/fonctions sur `src/load/**`.

## Alternatives écartées

- **`Date`/`Intl` dans le domaine** : dépendance à l'environnement et au fuseau, pièges du DST ; le parseur entier est court et testable.
- **Comparer des flottants au ratio** (`ratio >= 0.7`) : erreurs d'arrondi aux bornes (ex. 6,72 / 9,6) ; produits entiers retenus.
- **Réglage `workingDays` en base** : hors périmètre de la tâche, reste une donnée d'entrée, ajoutable plus tard sans changer le calcul.
- **Résultat typé (`Result`) pour les entrées invalides** : alourdit les appelants pour des cas qui ne peuvent venir que d'un bug (la validation se fait aux frontières via Zod) ; exception typée `LoadInputError` retenue.
- **Une seule alerte par chaîne de rouges** : masquerait la 3e semaine rouge ; l'écran peut dédupliquer.
- **Test de dérive dans le domaine** : exigerait que le domaine importe `shared`, ce que l'isolation interdit.

## Conséquences

- Une API de calcul unique, synchrone, utilisable à l'identique par le web et l'API ; consommateurs à venir : k6b.6, k4g.7 (ajouter `"@numee/domain": "workspace:*"` à `apps/web`/`apps/api`).
- Le niveau ne dépend jamais d'un arrondi d'affichage ; l'exposition du ratio non arrondi laisse l'écran libre.
- Limites assumées : événement externe multi-jours rattaché à sa semaine de début ; événement « toute la journée » à traiter par l'appelant ; `workingWeekdays` non persisté ; produits entiers sûrs tant que seuil ≤ 32 767 et score raisonnable (garde `Number.isSafeInteger` sur les produits).
- L'isolation du domaine devient vérifiée automatiquement par le lint ; `shared` porte désormais une devDependency de test vers `domain`.
