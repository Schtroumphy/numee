# Brief de contexte · numee-xt2.2 · Gérer mes domaines de vie (US-A3)

Epic xt2 (Année). Tâche API + web, dépend de xt2.1 (livrée, ADR 0011, incrément `docs/increments/numee-xt2.1-schema-annee`). Bloque xt2.3, xt2.5, k6b.1. Le schéma, le repository et les constantes existent déjà : **xt2.2 ajoute les routes HTTP, le branchement à l'inscription et l'écran web**, pas de migration attendue.

## 1. Existant à réutiliser

### packages/db

- `src/schema/life-domains.ts` : `id`, `user_id`, `name` (CHECK 1..40 après trim, brut ≤ 40), `emoji` (**nullable**, 1..16), `position` (entier dense, CHECK >= 0), timestamps. Index `user_id`, unique `(user_id, id)` (cible de la FK composite des objectifs), `(user_id, position)`. **Pas d'unicité de nom** (ADR 0011 §6, décision visible : les doublons sont légitimes ; ne pas renvoyer de 409 « nom déjà pris »).
- `src/locks.ts` : `DOMAINS_LOCK_NAMESPACE`. `src/seed.ts` crée déjà les 6 domaines par défaut du compte de démo, idempotent, avec le même verrou consultatif. **La partie « seed » de la tâche est donc déjà faite** : à vérifier (test `seed.int.test.ts`) plutôt qu'à réécrire.
- Deux chemins de création des défauts existent (seed SQL direct, repository `createDefaults`), alignés sur `DEFAULT_LIFE_DOMAINS` ; la parité est testée.

### packages/domain et packages/shared

- `domain/src/year.ts` : `DEFAULT_LIFE_DOMAINS` (Santé 🌿, Voyages ✈️, Carrière 🚀, Finances 💰, Maison 🏡, Relations 💛), `GOAL_STATUSES`, bornes. Aucune règle d'ordre ni de validation de domaine pure n'existe côté domaine : à ne créer que s'il y a une vraie règle (ex. déplacer un élément dans une liste pour le réordonnancement front ; fonction pure candidate, tests >= 90 %).
- `shared/src/year.ts` : `lifeDomainSchema` (sortie : id, name, emoji nullable, position, createdAt, updatedAt), `createLifeDomainSchema` (strict, `emoji` optionnel), `updateLifeDomainSchema` (strict, partiel, au moins un champ), `reorderLifeDomainsSchema` (`{ ids: uuid[] }`, min 1, sans doublon), bornes `LIFE_DOMAIN_NAME_MAX`/`EMOJI_MAX`. Exportés par `index.ts`. **Manque** : un schéma de liste de réponse (`z.array(lifeDomainSchema)`) à ajouter si la route renvoie un tableau.

### apps/api

- `repositories/life-domains.ts` (déjà dans `createRepositories` : `repos.lifeDomains`) : `list()`, `get(id)`, `create({name, emoji?})` (en fin), `update(id, patch)` (nom/emoji seulement, `null` si introuvable), `reorder(ids)` (atomique ; doit être **exactement** l'ensemble des domaines, sinon `InvalidReorderError`), `delete(id)` (`false` si introuvable, `LifeDomainInUseError` s'il reste des objectifs, retasse les positions), `createDefaults()` (idempotent, ne fait rien si au moins un domaine existe). Toutes les mutations d'existence/position prennent le verrou consultatif par utilisatrice.
- `repositories/errors.ts` : `InvalidReorderError('duplicate'|'unknown'|'missing')`, `LifeDomainInUseError(id, count)`. `messages.ts` contient déjà `lifeDomainInUse`, `invalidReorder`, `domainNotFound` (aucun code d'erreur dédié ni route ne les utilise encore : vérifier `ERROR_CODES`).
- `errors.ts` : `HttpError(status, code, message)`, `NotFoundError`, gestionnaire unique (400 validation avec `details`, 500 masqué). Il faudra des sous-classes ou `HttpError` directs : 409 (domaine utilisé), 400 ou 422 (réordonnancement invalide ; à trancher, défaut 400 `validation_error`-like).
- Modèle de route : `routes/me-settings.ts` (`registerMeSettingsRoutes(app, requireUser)`, `preValidation: requireUser`, schémas Zod en `schema.body`/`response`, `reposOf(request)`, `NotFoundError`, `serializers.ts` pour ligne -> sortie sans `user_id`, dates ISO). `app.ts` enregistre les routes ; **le préfixe `/api` est porté par nginx / le proxy dev**, les routes sont déclarées sans préfixe (ADR 0005). Le validateur Zod est `zod.ts` (`:id` en paramètre : valider `z.uuid()` pour éviter une erreur Postgres 22P02 sur un id mal formé, vérifier le comportement actuel).
- **Inscription** : `auth/auth.ts` (l.74-78) branche `databaseHooks.user.create.after = createUserSettingsHook(db, logger)`. `auth/user-settings-hook.ts` insère `user_settings` ; en cas d'échec, compense en supprimant l'utilisateur puis relance. **Point d'accroche des domaines par défaut** : étendre ce hook (ou en composer un second) pour appeler `createRepositories(db, user.id).lifeDomains.createDefaults()`, avec la **même compensation** (suppression de l'utilisateur, cascade sur tout) et le même logger sans PII. Question : une seule transaction (settings + domaines, plus propre) ou séquentiel avec compensation ? Défaut : une transaction si le repository accepte un exécuteur, sinon séquentiel. Renommage du fichier/hook (`user-bootstrap-hook` ?) à éviter si cela alourdit la revue ; tests existants : `user-settings-hook.test.ts`, `auth.int.test.ts`.
- Tests d'intégration : `test/repository.int.test.ts` et `year-repository.int.test.ts` (isolation repository, déjà couverts), `settings-http.int.test.ts` (modèle HTTP avec session via `auth-helpers.ts`), `auth.int.test.ts` (inscription ; y ajouter « l'inscrite a 6 domaines dans l'ordre »). Nouveau test HTTP à créer : CRUD, isolation (domaine d'un autre compte : 404), 401 sans session, 409, 400.
- Les comptes **déjà existants** (créés avant xt2.2 sans domaines) n'ont aucun domaine : migration de rattrapage ? Défaut : non (seule la démo existe en local) ; à noter. Option : `GET /life-domains` ne crée rien (lecture sans effet de bord).

### apps/web

- Stack : React Router (`app/router.tsx`, routes sous `RequireAuth` > `AppLayout`), TanStack Query, `api/client.ts` (`apiGet(path, schema)`, `ApiRequestError` avec `status`/`code`, messages français), `api/health.ts` comme modèle de hook, `api/query-client.ts`. Il n'existe **aucun** helper `apiPost/apiPatch/apiDelete` visible dans mon survol : vérifier `client.ts` (auth.ts en fait usage) avant d'en ajouter.
- `pages/Year.tsx` = `ComingSoonPage` (écran « Année » de xt2.4). La gestion des domaines (US-A3) n'a pas de maquette dans le dépôt : **consulter la maquette** (lien dans CLAUDE.md) pour l'emplacement (page `Année`, panneau, ou « Réglages »). Défaut proposé : sous-vue/section « Domaines de vie » de la page Année ou route dédiée (`/annee/domaines`), sans bloquer xt2.4.
- Conventions : textes dans `i18n/fr.ts` (clés `t(...)`, tests de parité `fr.test.ts`), composants `components/ui/{Button,Field,FormError,ErrorIcon}`, tokens `theme/tokens.css` (aucune couleur en dur, scan automatique `color-scan*.test.ts`), `test/a11y.test.tsx` + `axe.ts` (accessibilité), `test/render.tsx`. Réordonnancement : **doit être utilisable au clavier** (boutons monter/descendre avec annonce `aria-live`, pas de glisser-déposer seul). Emoji : champ texte simple (pas de sélecteur d'emoji existant, pas de nouvelle dépendance sans ADR) ; valider la longueur via le schéma partagé. Rouge/ambre/vert réservés à la charge : suppression et erreurs via le token d'erreur existant (`error-token.test.ts`).
- Affichage « domaine sans emoji » : `emoji` est nullable, prévoir un repli (initiale ou pastille neutre).

## 2. Exigences du PRD

- §3 : domaine = nom + emoji, personnalisable, 6 par défaut. §4.1 **US-A3** : « Je gère mes domaines de vie (nom, emoji, ordre) ». §8.4 `life_domains` (name, emoji, position). §8.3 : `user_id` lu en session, repositories. §3 seed : « un compte de démo, les domaines par défaut ». Tâche beads : défaut créés **au seed et à l'inscription**.
- Le PRD ne dit rien sur la suppression d'un domaine ni sur son archivage : suppression refusée tant qu'il a des objectifs (ADR 0011 §3) ; items (k6b.1) pourront utiliser SET NULL (« Sans domaine »), non traité ici.

## 3. Périmètre proposé

### Dans la tâche

1. API : `GET /life-domains`, `POST /life-domains` (201), `PATCH /life-domains/:id`, `PUT /life-domains/order` (ou `POST .../reorder`, corps `{ids}`, renvoie la liste ordonnée), `DELETE /life-domains/:id` (204 ; 404 ; 409 s'il reste des objectifs). Serializer, schéma de liste, erreurs 409/400 avec codes stables et messages français dans `messages.ts`. Routes dans `routes/life-domains.ts`, enregistrées dans `app.ts`.
2. Inscription : domaines par défaut créés par le hook `user.create.after` (avec compensation), tests unitaire + intégration.
3. Seed : vérifier le test existant (déjà couvert) ; compléter seulement si un cas manque.
4. Web : hooks TanStack Query (`api/life-domains.ts` : liste, création, modification, réordonnancement, suppression, invalidation de cache), écran de gestion (liste ordonnée, ajout, renommage, emoji, monter/descendre, suppression avec confirmation et message 409 clair), textes `fr.ts`, route, a11y (axe) et tests Testing Library.
5. Domaine : fonction pure de déplacement d'un id dans la liste si utilisée par le front (sinon rien : pas de logique métier dans les composants).
6. Doc vivante `docs/increments/numee-xt2.2-domaines-vie/index.html`, index des incréments, architecture si utile. Pas de nouvel ADR sauf décision structurante (verbe de réordonnancement, hook d'inscription transactionnel).

### Hors tâche

- Objectifs, upload, tuiles du vision board (xt2.3, xt2.4). Items et frigo (k6b.1). Bilans (xt2.5). Archivage de domaine (hors PRD). Sélecteur d'emoji riche. Rattrapage des comptes existants.

## 4. Risques

- **Inscription** : un échec de `createDefaults` ne doit jamais laisser un utilisateur à moitié créé (compensation, test avec échec simulé comme dans `user-settings-hook.test.ts`). Better Auth `create.after` : vérifier si l'erreur remonte bien en échec d'inscription.
- **Réordonnancement** : `InvalidReorderError` si la liste est périmée (domaine créé ailleurs) : le front doit recharger la liste et le dire clairement. Fenêtre de concurrence acceptée (dernier écrit gagne).
- **Id mal formé** dans l'URL : s'assurer d'un 400/404 et non d'un 500.
- **Cache TanStack** : invalider la liste après chaque mutation, et plus tard les clés des objectifs (affichent nom/emoji).
- **Accessibilité** : réordonnancement clavier, focus après suppression/déplacement, libellés explicites, contraste AA.
- **Emoji nullable** et grapheme multiples : longueur comptée en points de code (cohérent SQL/Zod) ; une séquence ZWJ longue peut dépasser 16 points de code.
- **Dépendance** : aucun package nouveau attendu ; sinon ADR.

## 5. Questions pour le plan (défauts proposés)

1. Verbe/route du réordonnancement : `PUT /life-domains/order` avec `{ids}` (défaut) ?
2. Réordonnancement invalide : 400 (défaut) ou 422 ; code d'erreur stable ?
3. Domaines par défaut à l'inscription : même transaction que `user_settings` (défaut si faisable) ou séquentiel avec compensation ?
4. Emplacement de l'écran (maquette) : section de la page Année (défaut) ou réglages ?
5. Suppression d'un domaine utilisé : 409 avec message actuel (défaut), sans option de réaffectation ?
6. Comptes existants sans domaines : aucun rattrapage (défaut) ?
7. Peut-on supprimer le dernier domaine (liste vide) ? Défaut : oui ; `createDefaults` ne réagit que si la liste est vide à l'inscription (pas de recréation automatique).
8. Emoji facultatif à la création (défaut oui, repli visuel côté web).
