# Brief de contexte · numee-xt2.3 · Créer, modifier, archiver un objectif annuel (US-A2)

Epic xt2 (Année). Tâche API + web, dépend de xt2.1 (schéma, ADR 0011) et xt2.2 (domaines, livrée). Bloque xt2.4 (vision board, US-A1) et xt2.6 (bilan). **Aucune migration attendue** : table, repository, grammaire de chemin d'image et `UPLOADS_DIR` existent. xt2.3 ajoute les routes HTTP, l'upload d'image, le service de fichiers et le formulaire web. L'écran vision board/liste reste à xt2.4.

## 1. Existant à réutiliser

### packages/db, domain, shared

- `db/src/schema/annual_goals.ts` : `year` (2000..2100), `domain_id` (FK composite `(user_id, domain_id)` -> `life_domains`, `ON DELETE RESTRICT`), `title` (1..120 après trim), `description` (nullable, <= 2000), `progress` smallint 0..100 (défaut 0), `image_path` (nullable, <= 255, grammaire SQL `annual_goals_image_path_ck`), `status` `active|archived`, timestamps. Index `(user_id, year, status)` et `(user_id, domain_id)`.
- `domain/src/year.ts` : `GOAL_STATUSES`, `PROGRESS_MIN/MAX`, `YEAR_MIN/MAX`, `isValidGoalYear`, `isGoalStatus`. Aucune règle d'objectif (pas de clamp, pas de calcul).
- `shared/src/year.ts` : `annualGoalSchema` (sortie : `imagePath` brut, `status`, dates ISO), `createAnnualGoalSchema` (strict : `year`, `domainId`, `title`, `description?`), `updateAnnualGoalSchema` (strict, partiel : `year`, `domainId`, `title`, `description`, `progress`). **Manque** : schéma de liste, schéma de params `:id` (uuid), schéma de requête (`year`, `includeArchived`), sortie avec URL d'image, refus d'un PATCH vide (le repository renvoie l'objet inchangé dans ce cas). `status` et `imagePath` sont volontairement hors PATCH.

### apps/api

- `repositories/annual-goals.ts` (déjà dans `repos.annualGoals`) : `listByYear(year, {includeArchived})` (trié par position du domaine, puis création), `get(id)`, `create(input)` (en transaction, domaine verrouillé `FOR SHARE`), `update(id, patch)` (idem si `domainId`), `archive` / `unarchive` (idempotents), `setImage(id, relativePath)` (exige `isSafeUploadRelativePath` **et** préfixe `<userId>/`, sinon `InvalidImagePathError`), `clearImage(id)`, `delete(id)`. **`setImage`/`clearImage` ne touchent jamais le disque** : écriture, remplacement et suppression de fichier sont à faire dans xt2.3. `setImage` ne renvoie pas l'ancien chemin : il faut `get` avant pour supprimer l'ancien fichier.
- `repositories/errors.ts` : `GoalDomainNotFoundError`, `InvalidImagePathError`. `routes/life-domains.ts` les traduit : `GoalDomainNotFoundError` -> `NotFoundError` (404). Même traduction à reprendre ici (domaine d'un autre compte : 404, pas de fuite). Vérifier si `InvalidImagePathError` a un code dans `ERROR_CODES`.
- `uploads/paths.ts` : `isSafeUploadRelativePath`, `resolveUploadPath(root, relative)` (absolu requis, reste sous la racine ; **liens symboliques non résolus**, ADR 0011 §7), `UnsafeUploadPathError`. `uploads/ensure-dir.ts` : `ensureUploadsDir` (appelé par `server.ts` avant `listen`, pas par `buildApp`).
- `env.ts` : `UPLOADS_DIR` (défaut `./uploads` depuis la racine du dépôt, absolu exigé en prod). **`buildApp` ne reçoit pas `env`/`uploadsDir` aujourd'hui** (`BuildAppOptions` : db, auth, resolveSession, trustedProxies, logger) : à ajouter (option `uploadsDir`), avec un dossier temporaire dans les tests d'intégration. Compose : `UPLOADS_DIR=/data/uploads`, volume nommé `uploads`.
- **Aucune dépendance multipart** (`apps/api/package.json` : fastify, better-auth, drizzle, zod, argon2). `routes/auth.ts` (l.177) montre un `addContentTypeParser('*', {parseAs:'buffer'})` dans un scope encapsulé : modèle pour isoler un parser propre à l'upload. Aucun `bodyLimit` réglé (défaut Fastify 1 Mo). Pas de dépendance de détection de type : la signature (magic bytes) se vérifie à la main pour PNG/JPEG/WebP.
- Modèle de route : `routes/life-domains.ts` (`preValidation: requireUser`, schémas Zod `params/body/response`, `reposOf(request)`, `toHttpError`, `NotFoundError`, `HttpError(status, code, message)`), enregistrée dans `app.ts`. Routes sans préfixe `/api` (porté par nginx/proxy Vite). `serializers.ts` n'a **pas** de `toAnnualGoalOutput` : à ajouter (sans `user_id`, dates ISO, `imageUrl`).
- Tests : `test/life-domains-http.int.test.ts` (modèle HTTP avec session via `auth-helpers.ts`), `year-repository.int.test.ts` (isolation repo). À créer : `goals-http.int.test.ts` (CRUD, 401, 404 inter-comptes, 400, domaine étranger, archivage, image).

### Infra

- `docker/nginx.conf.template` : `location /api/` seule vers l'API ; **pas de `client_max_body_size` (défaut 1 Mo) : un upload d'image recevra un 413** (ADR 0011 « Conséquences », à lever ici, à la taille max choisie + marge, limité à `/api/`). Pas de `location /uploads` : les images passeront par l'API (GET authentifié), donc rien à exposer dans nginx.
- Proxy dev Vite : `src/dev/proxy.ts` (`/api` -> API) ; le multipart passe tel quel.
- Non traité : sauvegarde du volume `uploads` (numee-c9g.2) ; purge des fichiers d'un compte supprimé (ADR 0011 la renvoie à xt2.3, voir question 10).

### apps/web

- `pages/Year.tsx` : `PageLayout` + `LifeDomainsSection` (xt2.2), commentaire « le vision board arrive avec xt2.4 ». `pages/year/` : `LifeDomainsSection`, `LifeDomainForm`, `LifeDomainRow`, `DeleteDomainDialog` (dialogue avec focus géré, erreurs 409/404, annonces `aria-live`, réordonnancement clavier) : **modèles directs** pour formulaire, dialogue de confirmation et gestion d'état.
- `api/client.ts` : `apiGet/apiPost/apiPut/apiPatch/apiDelete`, tous en **JSON** (`content-type: application/json`). **Pas d'envoi `FormData`** : ajouter un helper multipart (sans fixer `content-type`, le navigateur pose la frontière), même gestion d'`ApiRequestError`, timeout 10 s probablement trop court pour une image (à relever pour l'upload). `api/life-domains.ts` : modèle de hooks TanStack Query et de clés de cache (`LIFE_DOMAINS_KEY`).
- Conventions : textes dans `i18n/fr.ts` (+ parité `fr.test.ts`), `components/ui/{Button,Field,FormError,ErrorIcon}`, tokens `theme/tokens.css` (scan de couleurs en dur), axe (`test/a11y.test.tsx`), `test/render.tsx`. Pas de composant de dialogue, sélecteur ou barre de progression générique : à vérifier avant d'en créer. Progression : couleur vert sauge de la barre (US-A1) vs « rouge/ambre/vert réservés à la charge » (CLAUDE.md) : trancher avec les tokens existants avant xt2.4.

## 2. Exigences du PRD

- US-A2 : « Je crée, modifie, archive un objectif (titre, domaine, description, progression en %, image) ». Tâche beads : image par **dépôt sur la tuile**, archivage plutôt que suppression. US-A1 : l'image remplace l'emoji sur la tuile. §3 : une image optionnelle. §8.4 : `image_path` (fichier local). §13 décision 6 : images sur disque (volume `uploads`), chemin en base. §8.3 : `user_id` en session, repositories.
- Le PRD ne fixe ni formats, ni taille max, ni nombre d'objectifs par domaine/année, ni suppression définitive.

## 3. Périmètre proposé

### Dans la tâche

1. **API objectifs** : `GET /annual-goals?year=&includeArchived=`, `POST /annual-goals` (201), `GET /annual-goals/:id`, `PATCH /annual-goals/:id` (titre, domaine, description, progression, année), `POST /annual-goals/:id/archive` et `/unarchive` (ou PATCH `status`, voir Q2). Schémas partagés, serializer, codes d'erreur stables, textes dans `messages.ts`.
2. **Image** : `PUT /annual-goals/:id/image` (multipart, un fichier), `DELETE /annual-goals/:id/image` (204), `GET /annual-goals/:id/image` (flux authentifié, `Content-Type` fixé par le serveur, `X-Content-Type-Options: nosniff`, `Cache-Control: private`). Nom de fichier **généré** (UUID + extension déduite de la signature), sous `<userId>/`, écriture atomique (fichier temporaire puis rename), suppression de l'ancien fichier après succès en base. Contrôle par signature, limite de taille, un seul fichier.
3. `buildApp` reçoit `uploadsDir` ; nginx `client_max_body_size` ; ADR sur le multipart et l'accès aux images.
4. **Domaine** : fonction pure de normalisation/validation si une vraie règle apparaît (ex. `clampProgress`, étape de pas) ; sinon rien.
5. **Web** : hooks Query (`api/annual-goals.ts` : liste par année, création, modification, archivage/désarchivage, image), formulaire de création/édition (titre, domaine via `useLifeDomains`, description, progression, image avec dépôt par glisser-déposer **et** sélecteur de fichier clavier), confirmation d'archivage, état « archivés », textes `fr.ts`, a11y, tests. Emplacement provisoire dans `Year.tsx` (section « Objectifs »), l'intégration en tuiles reste à xt2.4.
6. Doc vivante `docs/increments/numee-xt2.3-objectifs-annuels/index.html`, index.

### Hors tâche

Vision board, toggle liste, tuiles (xt2.4) ; bilan et année suivante (xt2.6) ; sauvegarde du volume (c9g.2) ; recadrage/redimensionnement d'image ; suppression définitive d'un objectif (aucune route, le repository garde `delete` pour les tests/purge).

## 4. Risques

- **Sécurité de l'upload** : ne jamais faire confiance au nom ni au `Content-Type` client ; SVG et HTML refusés (script) ; lecture par signature ; taille bornée **en flux** (pas après mise en mémoire complète) ; nom généré ; chemin via `resolveUploadPath` ; liens symboliques non résolus (limite connue).
- **Isolation** : objectif/image d'un autre compte -> 404 ; `GET image` revérifie la propriété et le préfixe `<userId>/` du chemin stocké ; `domainId` étranger -> 404.
- **Cohérence disque/base** : échec entre écriture du fichier et mise à jour en base (fichier orphelin à nettoyer), ou suppression de l'ancien fichier ratée (journaliser sans PII, ne pas échouer la requête). Deux dépôts concurrents sur le même objectif : dernier écrit gagne, orphelin possible.
- **nginx 413** si la limite n'est pas levée en prod ; en dev le proxy Vite n'a pas de limite : tester la limite côté API.
- **Dépendance nouvelle** (`@fastify/multipart`) -> ADR obligatoire ; alternative sans dépendance : corps binaire brut (`PUT` avec `Content-Type: image/*`, voir Q1).
- **Accessibilité** : dépôt d'image **jamais** limité à la souris ; retour d'erreur (`aria-live`) ; `alt` de l'image ; barre de progression avec rôle/valeur ; progression saisissable au clavier (champ numérique ou curseur natif).
- **Images dans le cache navigateur** après remplacement : URL versionnée (`?v=<updatedAt>`) ou nom de fichier qui change à chaque dépôt.
- **Années** : filtre par `year` ; `domainId` modifié vers un autre domaine change l'ordre d'affichage ; PATCH sans champ -> 400.
- **Id mal formé** : params `z.uuid()` (comme xt2.2).

## 5. Questions pour le plan (défauts proposés)

1. Mode d'envoi : `@fastify/multipart` (ADR, défaut) ou corps binaire brut `PUT .../image` sans dépendance ? Défaut : **corps binaire brut** si le front envoie un seul fichier sans autre champ (moins de surface, pas de dépendance) ; passer à multipart si l'on veut garder la porte ouverte (ADR dans les deux cas).
2. Archivage : routes dédiées `POST /archive` / `/unarchive` (défaut, `status` hors PATCH comme dans le schéma) ?
3. Formats et taille : PNG, JPEG, WebP, **5 Mo** max (défaut) ; GIF et SVG refusés. 415 pour type refusé, 413 pour taille.
4. Servir l'image : `GET /annual-goals/:id/image` authentifié (défaut) avec `imageUrl` dans la sortie, ou URL statique publique non devinable ? Défaut : route authentifiée.
5. Sortie : remplacer `imagePath` par `imageUrl` (chemin disque non exposé, défaut) ou garder les deux ?
6. Remplacer ou supprimer l'image : supprimer l'ancien fichier immédiatement (défaut), après succès en base.
7. Liste : `GET /annual-goals?year=` obligatoire, défaut année courante ; `includeArchived` par défaut faux.
8. Désarchiver un objectif dont le domaine existe toujours : toujours possible (domaine protégé par FK `RESTRICT`) ; défaut oui.
9. Progression : entier libre 0..100, pas de lien avec l'archivage ni statut « terminé » (défaut) ; saisie par champ numérique + barre en lecture.
10. Purge des fichiers d'un compte supprimé : hors tâche, bead de suivi (défaut) ; ou nettoyage au démarrage des orphelins ? Défaut : bead de suivi.
11. Emplacement du formulaire : dialogue/panneau dans `Year.tsx` (défaut) en attendant xt2.4 ; consulter la maquette (lien CLAUDE.md) pour la mise en page de la tuile avec dépôt d'image.
12. Création sans image puis dépôt séparé (défaut, deux appels) ou création atomique avec image ? Défaut : deux appels, le dépôt n'est possible qu'après création.
13. Nombre d'objectifs par domaine/année : illimité (défaut, le PRD ne limite pas).
