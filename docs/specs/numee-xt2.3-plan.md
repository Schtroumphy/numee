# Plan technique · numee-xt2.3 · Créer, modifier, archiver un objectif annuel

Réfs : spec `numee-xt2.3.md`, brief `numee-xt2.3-brief.md`, ADR 0005, 0011, **0012 (nouveau : upload binaire, stockage, service)**, plan xt2.2 (format). Tâche API + web + nginx. **Aucune migration, aucune nouvelle dépendance, aucune déviation de stack.**

## 1. Réponses aux 13 questions du brief

| #   | Décision                                                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Corps binaire brut** `PUT /annual-goals/:id/image` (`Content-Type: image/*`), sans dépendance (ADR 0012 §1). Pas de multipart.                                                                                                                                                                           |
| 2   | Routes dédiées `POST /annual-goals/:id/archive` et `/unarchive` ; `status` reste hors PATCH. Réponse 200 = objectif (idempotent).                                                                                                                                                                          |
| 3   | **Écart avec le brief** : formats **JPEG, PNG, WebP, GIF**, 5 Mio max (la spec CA5 prime ; le brief excluait GIF). SVG/HTML refusés. 415 type, 413 taille, code stable `image_rejected`, message de la spec dans les deux cas. 5 Mo = 5 × 1024 × 1024 octets.                                              |
| 4   | `GET /annual-goals/:id/image` authentifié, flux, en-têtes durcis (ADR 0012 §5). Aucune route statique, rien dans nginx.                                                                                                                                                                                    |
| 5   | `imagePath` retiré de la sortie, remplacé par `imageUrl` (`/annual-goals/:id/image?v=<uuid du fichier>` ou `null`). Le web préfixe `/api` via le client.                                                                                                                                                   |
| 6   | Ancien fichier supprimé **après** succès en base (meilleur effort, échec journalisé sans PII). Nom unique par dépôt, donc pas de cache périmé.                                                                                                                                                             |
| 7   | `GET /annual-goals?year=` : `year` **obligatoire** côté API (pas d'horloge serveur ni de fuseau implicite) ; le web envoie l'année affichée, par défaut l'année courante de son fuseau. `includeArchived` défaut `false`.                                                                                  |
| 8   | Désarchivage toujours possible (domaine protégé par FK `RESTRICT`, et les objectifs suivent leur domaine à sa suppression).                                                                                                                                                                                |
| 9   | Progression entier 0-100 libre, sans lien avec le statut ; champ numérique + curseur natif `<input type="range">`, barre en lecture `role="progressbar"`. Règle `isValidProgress` déjà dans `@numee/domain` ; Zod en miroir (test de parité existant).                                                     |
| 10  | Purge des fichiers d'un compte supprimé : **hors tâche**, bead de suivi (avec nettoyage des orphelins/`.tmp` et sauvegarde du volume, numee-c9g.2).                                                                                                                                                        |
| 11  | Section « Objectifs » dans `pages/Year.tsx` sous les domaines ; création/édition dans un panneau en ligne (formulaire) ; tuile minimale avec zone de dépôt. Maquette non lisible hors navigateur : défaut appliqué, à confronter en revue (composants autonomes, déplaçables vers xt2.4).                  |
| 12  | **Deux appels** : `POST` puis `PUT .../image`. La zone de dépôt est active dès l'objectif créé ; dans le formulaire de création, l'image est choisie puis envoyée juste après la création (étape web, pas d'endpoint atomique). Échec du dépôt : l'objectif reste créé, erreur annoncée, réessai possible. |
| 13  | Objectifs par domaine et par année illimités.                                                                                                                                                                                                                                                              |

**Précisions de spec tranchées (défaut documenté, label `a-confirmer`)**

- CA1 cite la progression comme champ facultatif **à la création** : `createAnnualGoalSchema` gagne `progress` optionnel (défaut 0) et `create` du repository le transmet.
- « Objectif modifié avec un nouveau domaine : l'ancienne image ne reste pas accessible » : interprété comme **l'image remplacée/retirée n'est plus servie** ; changer de domaine **conserve** l'image de l'objectif.
- `year` n'est pas modifiable par l'API des objectifs (spec : pas proposé avant xt2.6) : le corps de PATCH l'omet (`.strict()` → 400 si fourni). Le schéma partagé `updateAnnualGoalSchema` reste inchangé pour xt2.6.
- Un objectif archivé refuse PATCH et PUT/DELETE image : **409** `goal_archived`.

## 2. Étapes et commits (`Refs: numee-xt2.3`, trailer Co-Authored-By)

| #   | Commit                                                                 | Contenu                                       |
| --- | ---------------------------------------------------------------------- | --------------------------------------------- |
| 0   | `📝 docs(docs): planifier les objectifs annuels et l'ADR 0012`         | ce plan + ADR                                 |
| 1   | `✨ feat(domain): règles des objectifs et détection du format d'image` | §3.1                                          |
| 2   | `✨ feat(shared): schémas des routes d'objectifs`                      | §3.2                                          |
| 3   | `✨ feat(api): progression à la création, image avec ancien chemin`    | §3.3 (repository)                             |
| 4   | `✨ feat(api): stockage des images d'objectifs`                        | §3.4 (`uploads/goal-images.ts`, `uploadsDir`) |
| 5   | `✨ feat(api): routes /annual-goals`                                   | §3.5                                          |
| 6   | `🔧 chore(docker): lever la limite de corps nginx pour l'API`          | §3.6                                          |
| 7   | `✨ feat(web): client API, hooks et dépôt d'image`                     | §3.7                                          |
| 8   | `✨ feat(web): section Objectifs de l'écran Année`                     | §3.8-3.9                                      |
| 9   | `✅ test(...)` (un commit par paquet d'intégration/a11y/e2e)           | §5                                            |
| 10  | `📝 docs(docs): incrément xt2.3`                                       | documentaliste                                |

Les tests unitaires partent avec leur code.

## 3. Fichiers et signatures

### 3.1 `packages/domain` : règles pures (étape 1)

`src/goals.ts` + `goals.test.ts`, exporté par `index.ts`. Tests ≥ 90 % (visé 100 %). Réutilise `isValidProgress`, `GoalStatus` de `year.ts`.

```ts
export const GOAL_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const GOAL_IMAGE_FORMATS = ['jpeg', 'png', 'webp', 'gif'] as const;
export type GoalImageFormat = (typeof GOAL_IMAGE_FORMATS)[number];
export const GOAL_IMAGE_META: Record<GoalImageFormat, { mime: string; ext: string }>;

/** Format réel d'après les octets magiques ; null si inconnu (SVG, HTML, tronqué...). */
export function detectImageFormat(bytes: Uint8Array): GoalImageFormat | null;

export type ImageCheck =
  | { ok: true; format: GoalImageFormat }
  | { ok: false; reason: 'empty' | 'too_large' | 'unsupported' };
/** Taille (octets) + en-tête : refuse vide, > 5 Mio, signature inconnue. */
export function checkGoalImage(bytes: Uint8Array, byteLength?: number): ImageCheck;

/** Un objectif archivé n'est modifiable qu'après désarchivage. */
export function canModifyGoal(status: GoalStatus): boolean;
```

Tests : une signature valide par format ; PNG tronqué ; `RIFF` sans `WEBP` ; `GIF8` sans `7a/9a` ; SVG/HTML/PDF/ZIP ; octets vides ; 5 Mio exactement accepté, +1 refusé ; `canModifyGoal` actif/archivé ; parité `GOAL_IMAGE_MAX_BYTES` avec la constante d'API.

La règle de progression 0-100 existe déjà (`isValidProgress`) : aucune duplication, pas de `clamp` (la valeur invalide est refusée, jamais corrigée).

### 3.2 `packages/shared` (étape 2) : `src/year.ts` (+ tests)

- `annualGoalSchema` : `imagePath` remplacé par `imageUrl: z.string().nullable()` (sortie ; vérifier les usages, `year.test.ts`, `year-repository.int.test.ts`).
- `annualGoalListSchema = z.array(annualGoalSchema)`.
- `goalParamsSchema = z.object({ id: z.uuid({ error: "Identifiant d'objectif invalide." }) }).strict()` (400, jamais 500).
- `listGoalsQuerySchema = z.object({ year: z.coerce → entier 2000..2100, includeArchived: z.enum(['true','false']).default('false').transform(v => v === 'true') }).strict()`.
- `createAnnualGoalSchema` : + `progress` optionnel.
- `updateGoalBodySchema = updateAnnualGoalSchema.omit({ year: true }).strict().refine(≥ 1 champ, 'Aucune modification fournie.')` (le repository renvoie sinon l'objet inchangé).
- Messages exacts de la spec (titre vide, domaine : `domainId` absent/invalide → « Choisissez un domaine pour cet objectif. » : message du schéma `domainId` modifié, le texte actuel « Le domaine est obligatoire. » est remplacé ; progression déjà conforme).
- Constantes d'image **non** dupliquées en shared (le corps n'est pas du JSON) ; les messages d'image vivent dans `messages.ts` (API) et `i18n/fr.ts` (web).

### 3.3 Repository (étape 3) : `apps/api/src/repositories/annual-goals.ts`

- `create` : écrit `progress` si fourni (défaut base 0).
- `setImage(id, path)` et `clearImage(id)` : transaction, lecture `FOR UPDATE` du chemin actuel, mise à jour, retour `{ goal, previousPath: string | null } | null` (ADR 0012 §8). Garde `isSafeUploadRelativePath` + préfixe `<userId>/` conservées. Tests du repository mis à jour dans la même étape.
- Aucune logique d'archivage ajoutée : `canModifyGoal` est appliqué par la route.

### 3.4 Stockage (étape 4) : `apps/api/src/uploads/goal-images.ts` + `app.ts`

```ts
export interface GoalImageStore {
  /** Écrit le fichier (temp + rename) sous <userId>/<uuid>.<ext> ; renvoie le chemin relatif. */
  save(userId: string, bytes: Buffer, format: GoalImageFormat): Promise<string>;
  open(relativePath: string): Promise<{ stream: Readable; size: number }>; // ENOENT -> null
  remove(relativePath: string): Promise<void>; // best effort : journalise, ne lève pas
}
export function createGoalImageStore(uploadsDir: string, log: FastifyBaseLogger): GoalImageStore;
```

- Nom : `<userId>/<randomUUID()>.<ext>`, `mkdir -p` du dossier utilisateur (`0o700`), temp `.<uuid>.tmp` (`0o600`, flag `wx`), `rename`. Chemin passé par `isSafeUploadRelativePath` + `resolveUploadPath`.
- `BuildAppOptions.uploadsDir?: string` (défaut : dossier temporaire refusé → l'option est **requise** pour monter les routes d'image ; `server.ts` passe `env.UPLOADS_DIR`). Tests : dossier temporaire par suite.

### 3.5 Routes (étape 5) : `apps/api/src/routes/annual-goals.ts` + `serializers.ts`

`registerAnnualGoalsRoutes(app, requireUser, store)`, `preValidation: requireUser`, sans préfixe `/api`, `user_id` jamais lu du corps (schémas `.strict()`), `reposOf(request)`. `toAnnualGoalOutput` (sans `user_id`, dates ISO, `imageUrl`). `GoalDomainNotFoundError` → `NotFoundError` (404, domaine d'un autre compte indiscernable d'un inconnu).

| Route                              | Entrée                           | Succès                              | Erreurs                                                                         |
| ---------------------------------- | -------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| `GET /annual-goals`                | query `year`, `includeArchived?` | 200 liste                           | 400, 401                                                                        |
| `POST /annual-goals`               | `createAnnualGoalSchema`         | 201 objectif                        | 400 (titre/domaine/progression), 401, 404 (domaine d'une autre)                 |
| `GET /annual-goals/:id`            | params                           | 200                                 | 400 (id), 401, 404                                                              |
| `PATCH /annual-goals/:id`          | params + `updateGoalBodySchema`  | 200                                 | 400, 404 (objectif ou domaine d'une autre), 409 `goal_archived`                 |
| `POST /annual-goals/:id/archive`   | params                           | 200 (idempotent)                    | 400, 404                                                                        |
| `POST /annual-goals/:id/unarchive` | params                           | 200 (idempotent)                    | 400, 404                                                                        |
| `PUT /annual-goals/:id/image`      | params + corps binaire (≤ 5 Mio) | 200 objectif                        | 404, 409 `goal_archived`, 413 / 415 `image_rejected`                            |
| `DELETE /annual-goals/:id/image`   | params                           | 200 objectif (écart au brief : 204) | 404, 409 `goal_archived` ; sans image : idempotent                              |
| `GET /annual-goals/:id/image`      | params                           | 200 flux                            | 404 (objectif absent, sans image, fichier manquant, préfixe ≠ `<userId>/`), 401 |

Détails :

- **Scope d'image** (plugin encapsulé pour `PUT`) : `addContentTypeParser(['image/jpeg','image/png','image/webp','image/gif'], { parseAs: 'buffer', bodyLimit: GOAL_IMAGE_MAX_BYTES })` ; autre type → 415 de Fastify. `setErrorHandler` local : `FST_ERR_CTP_BODY_TOO_LARGE` → 413 et `FST_ERR_CTP_INVALID_MEDIA_TYPE` → 415, tous deux `{ error: 'image_rejected', message: MESSAGES.imageRejected }` ; le reste est délégué au gestionnaire central. Le parser JSON global n'est pas touché ; le scope ne l'affecte pas.
- **Séquence PUT** : (1) objectif de la session (404) ; (2) `canModifyGoal` (409) ; (3) `checkGoalImage(body)` (415/413, signature, jamais l'en-tête) ; (4) `store.save` ; (5) `repos.annualGoals.setImage` — en cas d'échec : `store.remove(nouveau)` puis erreur relancée ; (6) `store.remove(previousPath)` hors chemin critique (journal sans PII). `DELETE` : `clearImage` puis `remove(previousPath)`.
- **GET image** : revérifie propriété (repository) et préfixe du chemin stocké ; `Content-Type` tiré de l'extension stockée (`GOAL_IMAGE_META`), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cache-Control: private, max-age=31536000, immutable`, `Content-Disposition: inline`. Flux (`reply.send(stream)`), erreur de lecture avant envoi → 404.
- `messages.ts` : `imageRejected` = « Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum. », `goalArchived` = « Un objectif archivé doit d'abord être désarchivé. », `invalidGoalId`. `ERROR_CODES` : `imageRejected`, `goalArchived`. Ne jamais journaliser le chemin complet ni le corps (masquage pino inchangé).

### 3.6 nginx (étape 6) : `docker/nginx.conf.template`

`client_max_body_size 6m;` dans `location /api/` seulement (le reste garde 1 Mo). Vérifier par un test de gabarit si un test de config existe, sinon note dans l'incrément + vérification manuelle au `deploy:local` (dépôt de 5 Mio réussi, 7 Mio → 413).

### 3.7 Web : client et hooks (étape 7)

- `api/client.ts` : `apiPutBinary<T>(path, body: Blob, contentType, schema)` (même gestion d'`ApiRequestError`, pas de `content-type: application/json`), délai `UPLOAD_TIMEOUT_MS = 60_000` ; un 413 sans corps JSON (nginx) est converti en `ApiRequestError` de code `image_rejected`. `apiPost` sans corps accepté pour archive/unarchive (à vérifier).
- `api/annual-goals.ts` : clés `['annual-goals', year]` ; `useAnnualGoals(year)` (appelle `includeArchived=true`, le web sépare actifs/archivés par `status`), `useCreateGoal`, `useUpdateGoal`, `useArchiveGoal`, `useUnarchiveGoal`, `useSetGoalImage`, `useRemoveGoalImage` ; chaque mutation met à jour/invalide `['annual-goals']`. `imageUrl` rendu via `apiUrl()` (préfixe `/api`).
- Avant envoi : `detectImageFormat` (domaine) sur les 12 premiers octets du `File` + taille ≤ 5 Mio ; `Content-Type` envoyé = type issu de la signature. Refus local = même message que le serveur, aucun appel.

### 3.8 Web : écran (étape 8)

`pages/Year.tsx` : `<LifeDomainsSection />` puis `<GoalsSection />` ; `pages/year/` : `GoalsSection`, `GoalForm`, `GoalTile`, `GoalImageDropzone`, `ArchiveGoalDialog` (réutilise le schéma de `DeleteDomainDialog` ; extraire un `ConfirmDialog` seulement s'il y a duplication nette).

- **Année affichée** : état local, initialisé à l'année courante (domaine : `yearOf(date, timeZone)` pure, testée), boutons « Année précédente / suivante » avec libellés, valeur annoncée.
- **Liste** : objectifs actifs de l'année (tuile : image ou emoji du domaine + titre, domaine, description, barre `role="progressbar"` `aria-valuenow/min/max` + « 40 % » en texte) ; bloc repliable « Archivés » (bouton `aria-expanded`) avec « Désarchiver ». États : chargement, erreur avec réessai, vide « Aucun objectif pour cette année » + « Nouvel objectif », archives vides « Aucun objectif archivé ». Sans aucun domaine : bouton désactivé et message « Créez d'abord un domaine de vie. » avec lien vers la section Domaines.
- **Formulaire** : titre (maxLength 120), domaine (`<select>` des domaines, option vide « Choisir un domaine »), description (textarea, 2000), progression (champ numérique `min=0 max=100 step=1` + `range` liés ; valeur invalide non corrigée, message de la spec via le schéma partagé), image. Validation client avec les schémas partagés ; erreurs via `FormError`, annoncées (`role="alert"`) et focus sur le premier champ en erreur ; 404 domaine : message et rechargement de la liste des domaines.
- **Dépôt d'image** (`GoalImageDropzone`) : zone `onDragOver/onDrop` avec état visuel (contour, token) **et** bouton « Choisir une image » (`<input type="file" accept="image/jpeg,image/png,image/webp,image/gif">` caché visuellement mais atteignable, bouton natif déclenchant `.click()`), « Remplacer l'image » / « Retirer l'image » (libellés incluant le titre : « Retirer l'image de Voyage au Japon »). Le glisser-déposer n'est qu'un raccourci : toute l'action existe au clavier. Zone `aria-live="polite"` : « Image enregistrée », « Image retirée » ; erreur `role="alert"`. `<img alt="">` décorative si le titre est affiché à côté, sinon `alt` = titre ; repli = pastille emoji du domaine (`aria-hidden`).
- **Archivage** : dialogue `role="alertdialog"` « Archiver l'objectif « {titre} » ? Vous pourrez le retrouver dans les archives. » (focus piégé, Échap annule, focus rendu au déclencheur ou au titre de section après archivage). Un objectif archivé n'affiche que « Désarchiver » (pas de modification) ; progression 100 % : reste actif.
- Tokens Tailwind uniquement ; **aucun** rouge/ambre/vert de charge pour la barre de progression : couleur d'accent neutre existante (à vérifier dans `tokens.css` ; sinon ajouter un token `progress` dans le fichier de tokens, pas de couleur en dur) ; scan de couleurs en dur vert.

### 3.9 Textes

`i18n/fr.ts`, groupe `goals.*` (titres, libellés, états vides, messages d'erreur, confirmation avec `{titre}`, annonces, `imageRejected`, `needDomain`) ; parité `fr.test.ts`. Aucun texte en dur.

## 4. Tests par critère d'acceptation

API : `apps/api/test/goals-http.int.test.ts` (session via `auth-helpers.ts`, `uploadsDir` temporaire) ; images de test : octets minimaux valides par format générés dans le test.

| CA  | Unitaire (domain / shared / store)                                                                                          | Intégration API                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Web (Testing Library / axe)                                                                                                                                                                                                                                                                                               | E2E                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| CA1 | shared create : titre+domaine seuls valides, `progress` optionnel, `status`/`imagePath`/`userId` refusés                    | `POST` 201 : `year` de la requête, `progress` 0, `status` `active`, `imageUrl` null ; relu par `GET ?year=` ; autre année absente ; deux objectifs de même titre ; plusieurs par domaine ; `progress` fourni à la création conservé                                                                                                                                                                                                                                          | création titre+domaine, apparition dans la liste de l'année affichée ; état vide ; sans domaine : action désactivée + message                                                                                                                                                                                             | `e2e` : créer un objectif sur `/annee`, le voir après rechargement            |
| CA2 | shared : titre `''`, `'   '`, domaine absent/mal formé → messages exacts                                                    | `POST`/`PATCH` titre `'   '` → 400 avec message exact ; domaine absent → 400 « Choisissez un domaine pour cet objectif. » ; rien modifié (relecture)                                                                                                                                                                                                                                                                                                                         | messages affichés et annoncés, focus sur le champ ; aucun appel réseau si invalide                                                                                                                                                                                                                                        |                                                                               |
| CA3 | shared : progression `-1`, `101`, `1.5`, `'12'` → message ; domain `isValidProgress`                                        | `PATCH` titre/domaine/description/progression relus à l'identique ; `progress` 101, 1.5, `null` → 400 ; description `null` efface ; PATCH `{}` → 400 ; `year`/`status`/`imagePath` dans le corps → 400 ; titre 121 → 400                                                                                                                                                                                                                                                     | modification et relecture après rechargement ; message de progression ; champ numérique ↔ curseur synchronisés                                                                                                                                                                                                            |                                                                               |
| CA4 | domain `detectImageFormat` ×4 formats ; `store` : écriture atomique, nom `<userId>/<uuid>.<ext>`, `remove` tolère l'absence | `PUT` (4 formats) 200, `imageUrl` renseignée, `GET image` renvoie les octets, `Content-Type` de la signature, `nosniff`, `private` ; **remplacement** : nouveau fichier lu, ancien supprimé du disque, ancienne URL → 404 ; `DELETE` : image retirée, fichier supprimé, `imageUrl` null ; échec base simulé : nouveau fichier supprimé ; relu après nouvelle lecture ; changer le domaine conserve l'image                                                                   | zone de dépôt (événement `drop` simulé) et bouton « Choisir une image » enregistrent ; image à la place de l'emoji ; remplacer ; retirer → emoji revient                                                                                                                                                                  | `e2e` : choisir une image via le sélecteur, recharger, image visible, retirer |
| CA5 | domain `checkGoalImage` (vide, 5 Mio, 5 Mio + 1, signature inconnue)                                                        | HTML/SVG envoyé avec `Content-Type: image/png` → 415 `image_rejected` (signature, pas l'en-tête) ; PNG avec `Content-Type: text/plain`/`image/svg+xml` → 415 ; 5 Mio + 1 → 413 (corps réel, pas seulement `Content-Length`) ; 5 Mio pile accepté ; corps vide → 415 ; objectif et fichier **inchangés** après chaque refus                                                                                                                                                   | refus local avant appel (type/taille) avec le message exact, `role="alert"`, objectif inchangé ; 413 nginx sans JSON affiche le même message                                                                                                                                                                              |                                                                               |
| CA6 | domain `canModifyGoal`                                                                                                      | `archive` : disparaît de `GET` par défaut, présent avec `includeArchived=true` avec image et progression intactes, `GET image` toujours servi ; idempotent ; PATCH/PUT/DELETE image archivé → 409 ; `unarchive` : actif, progression et image conservées ; **aucune route DELETE d'objectif** (404/405)                                                                                                                                                                      | dialogue de confirmation (texte exact, annulation sans appel), bloc « Archivés », désarchivage ; vide « Aucun objectif archivé » ; 100 % reste actif                                                                                                                                                                      | `e2e` : archiver, retrouver dans les archives, désarchiver                    |
| CA7 | `store` : chemin hors `<userId>/` refusé ; traversées (`..`, absolu) refusées                                               | **A/B sur chaque route** : `GET` liste n'expose pas B ; `GET`/`PATCH`/`archive`/`unarchive`/`PUT`/`DELETE`/`GET image` sur l'id de B → 404 identique à un id inexistant, données et fichiers de B intacts ; `POST` et `PATCH` avec le `domainId` de B → 404 ; `userId` dans le corps → 400 ; chemin en base d'un autre préfixe → 404 à la lecture ; id non uuid (`abc`, `1`) → 400 ; 401 sans session partout ; test d'isolation repository (`year-repository.int`) complété | —                                                                                                                                                                                                                                                                                                                         |                                                                               |
| CA8 | —                                                                                                                           | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | axe sans violation (liste, formulaire, dialogue, zone de dépôt, état vide, archives) ; parcours complet **au clavier** (créer, modifier, choisir/retirer image, archiver, désarchiver) ; libellés de champs, erreurs annoncées, `progressbar` avec `aria-valuenow` ; `color-scan*.test.ts` et `error-token.test.ts` verts |                                                                               |

Autres : `repository.int` (`setImage`/`clearImage` renvoient `previousPath`, rollback, préfixe) ; test du `server.ts`/`buildApp` avec `uploadsDir` ; `pnpm ci:local` complet avant la revue.

## 5. Règles transverses respectées

- Règles métier (formats, taille, signatures, progression, modifiabilité, année courante) dans `packages/domain` uniquement ; routes et composants appliquent ces fonctions.
- Zod aux frontières (params, query, corps JSON) ; le corps binaire est contrôlé par `checkGoalImage` (frontière équivalente, côté serveur et côté client).
- `user_id` lu en session, jamais du corps ; repositories filtrés ; chemin de fichier toujours sous `<userId>/` ; test d'isolation A/B HTTP et repository.
- TypeScript strict, tokens de thème, textes en français centralisés, AA, clavier d'abord (le dépôt d'image existe sans souris).

## 6. Risques

1. **Fichier orphelin** (arrêt entre `rename` et base, `.tmp`) : ordre écrire → base → supprimer l'ancien ; dette tracée (bead : balayage des orphelins/`.tmp`, purge de compte).
2. **Dépôts concurrents** : `previousPath` lu sous `FOR UPDATE` dans la transaction → chaque ancien fichier supprimé une fois ; dernier écrit gagne.
3. **Contournement du type** : signature obligatoire, nom généré, `nosniff` + CSP `sandbox` ; SVG refusé ; GIF/WebP animés acceptés (pas d'exécution).
4. **413 nginx HTML** pour > 6 Mio : géré côté web ; fenêtre 5-6 Mio rejetée par l'API en JSON.
5. **Mémoire** : buffer jusqu'à 5 Mio par requête, parser limité en flux ; acceptable pour un usage perso.
6. **Écart formats brief/spec** (GIF) : spec suivie ; pas de coût.
7. **Maquette non consultée** : emplacement et forme de la tuile à vérifier en revue ; composants autonomes.
8. **Cache** : `immutable` sûr car nom unique par dépôt ; changement de nom → `imageUrl` change.
9. **Sauvegardes** : le volume `uploads` n'est pas couvert par `db:backup` (numee-c9g.2) : noté dans l'incrément.
10. **Course archivage/modification** : `canModifyGoal` vérifié avant l'écriture, sans verrou ; fenêtre négligeable (usage mono-utilisatrice), notée.
11. **Symlinks** non résolus (ADR 0011 §7) : seul le serveur écrit dans `uploads`.
12. **Drag and drop** peu testable sous jsdom : événements `drop` simulés ; le chemin clavier fait foi.

## 7. ADR

**ADR 0012** (images d'objectifs : upload binaire brut, stockage disque, service authentifié), rédigé avec ce plan. Complète ADR 0011 §7 et lève la dette nginx de la section « Conséquences » de l'ADR 0011.

## 8. Hors périmètre

Vision board, toggle liste et tri (xt2.4), bilan et année suivante (xt2.6), suppression définitive, recadrage/redimensionnement, purge de compte, sauvegarde du volume (c9g.2), lien `goal_id` des éléments, tout `git push`.
