# Plan technique · numee-xt2.2 · Gérer mes domaines de vie

Réfs : spec `numee-xt2.2.md`, brief `numee-xt2.2-brief.md`, ADR 0005, 0007, 0011, plan xt2.1. Tâche API + web, **aucune migration**, aucune nouvelle dépendance, aucune déviation de stack. Pas de nouvel ADR : les décisions ci-dessous prolongent les ADR 0005/0007/0011 (voir §7).

## 1. Réponses aux 8 questions du brief

| #   | Décision                                                                                                                                                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `PUT /life-domains/order`, corps `{ ids }`, réponse 200 = liste ordonnée.                                                                                                                                                                                               |
| 2   | Liste périmée ou invalide (`InvalidReorderError`) : **400**, code stable `invalid_reorder`, message `MESSAGES.invalidReorder`. Le web recharge la liste.                                                                                                                |
| 3   | Inscription : **séquentiel avec compensation** (settings puis `createDefaults`), comme `user_settings`. Pas de transaction commune : le repository prend ses propres transactions et verrous (ADR 0011 §5) ; en cas d'échec on supprime l'utilisateur (cascade totale). |
| 4   | Écran dans `Year.tsx` : section « Domaines de vie » de la page Année (route `/annee`, pas de route dédiée). Maquette non consultable depuis l'agent (artefact claude.ai non lisible hors navigateur) : défaut appliqué, à confronter à la maquette à la revue de code.  |
| 5   | Domaine utilisé : **409** `life_domain_in_use` sans destination, **avec réaffectation** si `?moveGoalsTo=<id>` (la spec xt2.2 CA7 prime sur le défaut du brief).                                                                                                        |
| 6   | Comptes existants sans domaine : aucun rattrapage ; noté dans l'incrément. `GET` ne crée rien.                                                                                                                                                                          |
| 7   | Supprimer le dernier domaine sans objectif : permis (état vide CA2). Pas de recréation automatique.                                                                                                                                                                     |
| 8   | Emoji facultatif, `null` autorisé pour le retirer ; repli visuel = pastille neutre avec initiale du nom (aria-hidden).                                                                                                                                                  |

**Écart à signaler** : la spec dit « nom limité à 80 caractères », le schéma livré en xt2.1 (CHECK SQL, Zod, ADR 0011) fixe **40**. On garde 40 (changer exigerait migration + ADR) ; la spec est corrigée dans l'incrément (note beads `a-confirmer`).

## 2. Étapes et commits (`Refs: numee-xt2.2`, trailer Co-Authored-By)

| #   | Commit                                                                  | Contenu           |
| --- | ----------------------------------------------------------------------- | ----------------- |
| 0   | `📝 docs(docs): planifier la gestion des domaines de vie`               | ce plan           |
| 1   | `✨ feat(domain): règles de suppression et de déplacement des domaines` | §3.1              |
| 2   | `✨ feat(shared): schémas des routes de domaines`                       | §3.2              |
| 3   | `✨ feat(api): suppression avec déplacement des objectifs`              | §3.3 (repository) |
| 4   | `✨ feat(api): routes /life-domains`                                    | §3.4              |
| 5   | `✨ feat(api): domaines par défaut à l'inscription`                     | §3.5              |
| 6   | `✨ feat(web): client API et hooks des domaines`                        | §3.6              |
| 7   | `✨ feat(web): écran de gestion des domaines de vie`                    | §3.7-3.8          |
| 8   | `✅ test(...)` (un commit par paquet de tests d'intégration/a11y)       | §5                |
| 9   | `📝 docs(docs): incrément xt2.2`                                        | documentaliste    |

Les tests unitaires partent avec leur code (étapes 1-3, 5-7).

## 3. Fichiers et signatures

### 3.1 `packages/domain` : règles pures (étape 1)

`src/life-domains.ts` + `life-domains.test.ts`, exporté par `index.ts`. Tests ≥ 90 % (visé 100 %).

```ts
export type DomainDeletionPlan =
  | { action: 'delete' } // aucun objectif
  | { action: 'move_then_delete'; targetId: string }
  | { action: 'refuse'; reason: 'needs_target' | 'last_domain' | 'invalid_target' };

export function planDomainDeletion(input: {
  domainId: string;
  domainIds: readonly string[]; // tous les domaines de l'utilisatrice, y compris domainId
  goalCount: number; // actifs + archivés
  moveToId?: string | null;
}): DomainDeletionPlan;
```

Règles : `goalCount === 0` → `delete` (même s'il est seul, même si `moveToId` est fourni et ignoré) ; sinon, domaine seul → `refuse/last_domain` ; `moveToId` absent → `needs_target` ; `moveToId === domainId` ou absent de `domainIds` → `invalid_target` ; sinon `move_then_delete`.

```ts
export type MoveDirection = 'up' | 'down';
/** Nouvel ordre ; renvoie la même liste (copie) aux bornes ou si l'id est absent. */
export function moveId<T>(ids: readonly T[], id: T, direction: MoveDirection): T[];
/** Déplacement par glisser-déposer : de l'index `from` vers `to` (bornes bridées). */
export function moveToIndex<T>(ids: readonly T[], from: number, to: number): T[];
```

Tests : chaque branche de `planDomainDeletion` (CA6, CA7, domaine seul avec/sans objectifs, cible = soi, cible inconnue) ; `moveId` haut/bas/bornes/id absent/immuabilité de l'entrée ; `moveToIndex` bornes et index identiques.

### 3.2 `packages/shared` (étape 2)

Dans `src/year.ts` (+ tests) :

- `lifeDomainListSchema = z.array(lifeDomainSchema)`.
- `lifeDomainParamsSchema = z.object({ id: z.uuid(...) }).strict()` : message « Identifiant de domaine invalide. » → **400** (jamais 500/22P02).
- `deleteLifeDomainQuerySchema = z.object({ moveGoalsTo: z.uuid().optional() }).strict()`.
- `reorderLifeDomainsSchema` existant réutilisé tel quel.
- Limites inchangées (nom 40, emoji 16).

### 3.3 Repository (étape 3) : `apps/api/src/repositories/life-domains.ts`

`delete(id, options?: { moveGoalsTo?: string | null })` (signature rétrocompatible) :

1. Transaction, `lockDomains`, lecture `FOR UPDATE` du domaine (sinon `false`).
2. Lecture des `domainIds` de l'utilisatrice et du `goalCount` (actifs + archivés).
3. `planDomainDeletion(...)` (domaine) : `delete` → comme aujourd'hui ; `move_then_delete` → `UPDATE annual_goals SET domain_id = target WHERE user_id AND domain_id = id`, puis DELETE + retassement des positions ; `refuse` → erreurs typées : `needs_target` → `LifeDomainInUseError(id, count)`, `last_domain` → nouvelle `LastDomainWithGoalsError` (`life_domain_last_with_goals`, `MESSAGES.lastDomainWithGoals`), `invalid_target` → `GoalDomainNotFoundError(moveToId)` si inconnue, `InvalidMoveTargetError` (`invalid_move_target`) si cible = domaine supprimé.
4. Tout ou rien : toute erreur annule la transaction (objectifs non déplacés, CA7 « rien n'est modifié »). La FK composite `(user_id, domain_id)` garantit en plus qu'une cible d'une autre utilisatrice est impossible.

Aucune logique métier dans le repository au-delà de l'application du plan renvoyé par le domaine.

`messages.ts` : `lifeDomainInUse` aligné sur la spec : « Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer. » (met à jour le test existant) ; ajouts `lastDomainWithGoals` : « Impossible de supprimer votre seul domaine tant qu'il contient des objectifs. », `invalidMoveTarget`, `invalidLifeDomainId`. `ERROR_CODES` : `lifeDomainInUse`, `lastDomainWithGoals`, `invalidReorder`, `invalidMoveTarget`, `domainNotFound` (404 `not_found` conservé pour « introuvable » côté route).

### 3.4 Routes (étape 4) : `apps/api/src/routes/life-domains.ts`

`registerLifeDomainsRoutes(app, requireUser)`, enregistré dans `app.ts`, `preValidation: requireUser`, sans préfixe `/api` (ADR 0005). Sérialiseur `toLifeDomainOutput` dans `serializers.ts` (sans `user_id`, dates ISO). `user_id` jamais lu du corps (schémas `.strict()`).

| Route                      | Corps / params                    | Succès             | Erreurs                                                                                                                                     |
| -------------------------- | --------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /life-domains`        |                                   | 200 liste          | 401                                                                                                                                         |
| `POST /life-domains`       | `createLifeDomainSchema`          | 201 domaine        | 400 (nom vide : « Le nom du domaine est obligatoire. »), 401                                                                                |
| `PATCH /life-domains/:id`  | params + `updateLifeDomainSchema` | 200                | 400, 404 (autre compte inclus)                                                                                                              |
| `PUT /life-domains/order`  | `reorderLifeDomainsSchema`        | 200 liste ordonnée | 400 `invalid_reorder`                                                                                                                       |
| `DELETE /life-domains/:id` | params + query `moveGoalsTo?`     | 204                | 400 (id mal formé), 404 (domaine ou cible d'une autre), 409 `life_domain_in_use` / `life_domain_last_with_goals`, 400 `invalid_move_target` |

Traduction des erreurs de repository en `HttpError` dans la route (petite fonction `toHttpError`), le gestionnaire central reste inchangé. `PUT /order` est déclaré avant `/:id` (méthodes différentes de toute façon).

### 3.5 Inscription (étape 5) : `apps/api/src/auth/user-settings-hook.ts`

Extension du hook existant (nom conservé pour alléger la revue ; commentaire de tête mis à jour) : dans le `try`, après l'insertion de `user_settings`, `await createRepositories(db, user.id).lifeDomains.createDefaults()`. Même `catch` : suppression de l'utilisateur (cascade settings + domaines), journal sans PII, erreur d'origine relancée. Idempotence : `createDefaults` ne fait rien si un domaine existe (CA1 « pas de doublon »). Le seed garde son chemin SQL direct (parité déjà testée).

Risque vérifié par test : une erreur de `create.after` fait échouer l'inscription (test d'intégration avec échec simulé).

### 3.6 Web : client et hooks (étape 6)

- `api/client.ts` : ajout `apiPut`, `apiPatch`, `apiDelete` (même fonction `request`, 204 sans corps accepté pour `apiDelete`, schéma optionnel). Tests dans `client.test.ts`.
- `api/life-domains.ts` : clés `['life-domains']` ; `useLifeDomains()`, `useCreateLifeDomain()`, `useUpdateLifeDomain()`, `useReorderLifeDomains()` (mise à jour optimiste du cache, rollback + rechargement sur erreur), `useDeleteLifeDomain()`. Chaque mutation invalide `['life-domains']` (et plus tard les clés d'objectifs, xt2.3).

### 3.7 Web : écran (étape 7)

`pages/Year.tsx` rend `<LifeDomainsSection />` (`pages/year/LifeDomainsSection.tsx`, composants `LifeDomainRow`, `LifeDomainForm`, `DeleteDomainDialog`). Le titre de page « Année » reste ; le reste de la page (vision board) est xt2.4 : un emplacement documenté, pas de blocage.

- Liste ordonnée (`<ul>`/`<li>`) : pastille emoji (ou initiale), nom, boutons « Monter », « Descendre » (libellés explicites : « Monter Santé »), « Modifier », « Supprimer ». Boutons haut/bas désactivés aux bornes ; ordre calculé par `moveId` du domaine. Zone `aria-live="polite"` : « Santé déplacé en position 2 sur 6 ». Le focus reste sur le bouton déplacé (clé stable `id`).
- Glisser-déposer : HTML5 natif (`draggable`, `moveToIndex`), aucune dépendance ; l'alternative clavier est la référence.
- Formulaire création/édition : champs nom (maxLength 40) et emoji (texte, facultatif, vider = retirer), erreurs via `FormError` (« Le nom du domaine est obligatoire. », validation avec `createLifeDomainSchema` côté client, message serveur sinon).
- Suppression : dialogue de confirmation `role="alertdialog"` « Supprimer le domaine « {nom} » ? ». Premier `DELETE` sans destination : si 409 `life_domain_in_use`, le dialogue affiche le message et un `<select>` « Déplacer les objectifs vers » (autres domaines, aucune préselection) ; le bouton de confirmation reste inactif tant qu'aucun choix n'est fait ; rien n'est envoyé avant. 409 `life_domain_last_with_goals` : message dans le dialogue, pas de choix. Après suppression, focus sur le titre de la section (ou le bouton « Ajouter un domaine » si la liste est vide).
- État vide : « Aucun domaine pour l'instant » + bouton « Ajouter un domaine ». États de chargement et d'erreur de liste (réessayer) comme `api/health`.
- Erreur 400 `invalid_reorder` : message « La liste a changé, elle a été rechargée. » et refetch.
- Tokens : classes Tailwind issues de `theme/tokens.css` uniquement ; erreurs avec le token d'erreur existant ; **aucun** rouge/ambre/vert de charge pour les actions de suppression (réservés à la charge).

### 3.8 Textes (étape 7)

`i18n/fr.ts`, groupe `lifeDomains.*` (titre, état vide, libellés de boutons, `moved`, confirmations, messages d'erreur) ; aucun texte en dur dans les composants ; `fr.test.ts` inchangé (parité de clés).

## 4. Tests par critère d'acceptation

| CA  | Unitaire                                                                                                                | Intégration API (`apps/api/test/life-domains-http.int.test.ts`, session via `auth-helpers.ts`)                                                                                                                                                                                                                                                                                                                                                             | Web (Testing Library / axe)                                                                                                                                 | E2E                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| CA1 | `user-settings-hook.test.ts` : appelle `createDefaults`, compensation si échec (settings ou domaines), journal sans PII | `auth.int.test.ts` : inscription → 6 domaines, ordre et emojis = `DEFAULT_LIFE_DOMAINS` ; échec simulé de `createDefaults` → inscription refusée, utilisateur absent ; second appel du hook sans doublon ; seed déjà couvert par `seed.int.test.ts` (vérifier)                                                                                                                                                                                             |                                                                                                                                                             | `e2e` : inscription puis écran Année montre 6 domaines |
| CA2 |                                                                                                                         | `GET` trié par position ; liste vide `[]` ; 401 sans session                                                                                                                                                                                                                                                                                                                                                                                               | liste dans l'ordre avec emoji et nom ; état vide « Aucun domaine pour l'instant » + action                                                                  |                                                        |
| CA3 | shared : nom vide/espaces/41 caractères, emoji vide → null                                                              | `POST` 201 en dernière position ; emoji absent → `null` ; nom `'   '` → 400 avec message exact ; `userId` dans le corps → 400 ; deux noms identiques acceptés                                                                                                                                                                                                                                                                                              | formulaire : création, message d'erreur, focus sur l'erreur                                                                                                 |                                                        |
| CA4 | shared update : au moins un champ                                                                                       | `PATCH` nom / emoji / `emoji: null` ; nom vide → 400 ; relu par `GET` ; `position` dans le corps → 400                                                                                                                                                                                                                                                                                                                                                     | modification, retrait de l'emoji, erreur nom vide                                                                                                           |                                                        |
| CA5 | domain `moveId`, `moveToIndex`                                                                                          | `PUT /order` : permutation relue après nouvelle lecture ; positions 0..n-1 ; doublon / manquant / inconnu / id d'une autre → 400 `invalid_reorder` sans écriture ; id non uuid → 400                                                                                                                                                                                                                                                                       | boutons monter/descendre (clavier : Entrée), bornes désactivées, annonce `aria-live`, glisser-déposer simulé, rollback sur erreur                           | `e2e` : réordonner puis recharger la page              |
| CA6 | domain `planDomainDeletion`                                                                                             | `DELETE` 204 sans objectif ; positions retassées ; 404 si déjà supprimé ; suppression du dernier domaine sans objectif OK                                                                                                                                                                                                                                                                                                                                  | confirmation « Supprimer le domaine « {nom} » ? », annulation sans appel, disparition                                                                       |                                                        |
| CA7 | domain (toutes branches)                                                                                                | sans `moveGoalsTo` : 409 `life_domain_in_use`, objectifs et domaine intacts ; avec cible : objectifs actifs **et archivés** déplacés, domaine supprimé, atomicité (échec simulé → rien déplacé) ; domaine seul avec objectifs : 409 `life_domain_last_with_goals` ; cible = soi : 400 `invalid_move_target` ; cible d'une autre utilisatrice : 404 ; (objectifs insérés via le repository `annualGoals` / SQL, la route des objectifs n'existe pas encore) | dialogue : choix obligatoire (bouton inactif), appel avec `moveGoalsTo`, message du domaine seul                                                            |                                                        |
| CA8 |                                                                                                                         | A/B sur **chaque** route : `GET` n'expose pas B ; `PATCH`/`DELETE`/`moveGoalsTo` sur id de B → 404 `not_found` identique à un id inexistant, données de B inchangées ; `PUT /order` avec ids de B → 400 ; `:id` mal formé (`abc`, `1`, ` `) → 400 et non 500 ; `user_id` du corps rejeté                                                                                                                                                                   | axe sans violation (écran, dialogue, état vide) ; tout atteignable au clavier ; libellés accessibles ; `color-scan*.test.ts` et `error-token.test.ts` verts |                                                        |

Autres : `repository.int` complété (`delete` avec `moveGoalsTo`, rollback, cible étrangère) ; `year-repository.int` inchangé et vert ; `pnpm ci:local` complet avant la revue.

## 5. Règles transverses respectées

- Règles métier dans `packages/domain` uniquement ; repository et composants appliquent le plan/les fonctions pures.
- Validation Zod aux frontières (params, query, corps), schémas dans `packages/shared`.
- `user_id` : lu en session via `reposOf(request)`, jamais du corps ; repositories filtrés ; test d'isolation HTTP et repository.
- TypeScript strict, tokens de thème, textes centralisés en français, contraste AA, clavier.

## 6. Risques

1. **Better Auth `create.after`** : si l'erreur ne faisait pas échouer l'inscription, l'utilisatrice resterait sans domaines : test d'intégration dédié ; la compensation supprime l'utilisateur.
2. **Réordonnancement concurrent** : « dernier écrit gagne », liste périmée → 400 et rechargement.
3. **Comptes sans domaine** (avant xt2.2) : pas de rattrapage ; l'état vide permet d'en créer.
4. **Écart 40/80 caractères** : voir §1, à confirmer par Prysca (`a-confirmer`).
5. **Maquette non consultée** : emplacement dans `/annee` à vérifier en revue de code ; coût d'un déplacement faible (composant autonome).
6. **Emoji multi-points de code** : limite 16 points de code (SQL/Zod) ; une séquence ZWJ très longue sera refusée avec « L'emoji est trop long. ».
7. **Message 409 modifié** (`lifeDomainInUse`) : le test existant du repository doit être mis à jour dans la même étape.
8. **Domaine sans objectifs affichés** : le web ignore le nombre d'objectifs (pas de route avant xt2.3) ; il découvre le cas par le 409 puis propose la destination. Si xt2.3 expose le décompte, on pourra proposer le choix d'emblée.
9. **Drag & drop** : non couvert finement par jsdom ; la fonction pure est testée, le chemin clavier fait foi.

## 7. ADR

Aucun nouvel ADR. Décisions rattachées : ADR 0011 §3 (suppression RESTRICT) complétée par la réaffectation atomique des objectifs (mentionnée dans l'incrément et dans une note sous l'ADR 0011 : « suite xt2.2 »), ADR 0007 §6 (compensation d'inscription) étendue aux domaines.

## 8. Hors périmètre

Routes des objectifs (xt2.3), éléments du mois et frigo (k6b.1), vision board (xt2.4), bilans (xt2.5), archivage de domaine, sélecteur d'emoji, rattrapage des comptes existants, tout `git push`.
