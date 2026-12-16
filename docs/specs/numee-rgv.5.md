# numee-rgv.5 · apps/api : Fastify, GET /health, repositories filtrés par user_id

Statut : auto-validée (mode autonome). Références PRD : §8 (stack), §8.3 (multi-utilisateur), §9 (GET /health, variables d'environnement), §13.

## Contexte et user story

Tâche d'infrastructure (pas d'écran). Elle pose le serveur d'API et le garde-fou d'isolation des données, avant l'authentification (numee-rgv.6).

> En tant que développeuse de Numee, je veux une API démarrable qui expose l'état de santé, valide ses entrées et n'accède aux données que via des repositories filtrés par utilisateur, afin que chaque epic suivante hérite d'une isolation multi-utilisateur sûre par construction.

## Périmètre

- Application API (`apps/api`) démarrable via `pnpm dev`, port et hôte configurables par variables d'environnement (documentées dans `.env.example`).
- `GET /health` : indique si l'API et la base répondent.
- Validation des entrées (corps, paramètres, requête) aux frontières avec les schémas partagés (`packages/shared`) ; réponse d'erreur uniforme en français.
- Notion d'« utilisateur courant » : l'API lit l'identité depuis la session, jamais depuis le corps, les paramètres ou l'URL. Un **point d'injection** (résolveur d'utilisateur courant remplaçable) permet de tester sans authentification réelle ; rgv.6 le branchera sur Better Auth.
- Couche repository : tout accès aux données métier passe par un repository construit pour un utilisateur donné ; toute lecture, modification ou suppression est filtrée par `user_id`, toute création force le `user_id` courant.
- Premier repository concret : réglages (`user_settings`), seule table métier existante.
- Une route exemple protégée (lecture des réglages de l'utilisateur courant) pour démontrer le chemin session → repository.
- Test d'intégration d'isolation sur Postgres Docker.

## Hors périmètre

- Better Auth, inscription, connexion, cookies (rgv.6) ; en l'absence de session l'API répond « non authentifié ».
- Autres tables et repositories (créés par leur epic) ; Row Level Security.
- Appel depuis le front, CORS spécifique, déploiement (`pnpm deploy:local` consomme `/health`, mais son script relève d'une autre tâche).
- Aucun `git push`.

## Critères d'acceptation

- **CA1** · Given Postgres démarré et migré, When j'appelle `GET /health`, Then la réponse est 200 avec un statut « ok » et l'état de la base « ok », sans session requise.
- **CA2** · Given la base injoignable, When j'appelle `GET /health`, Then la réponse est 503 avec l'état de la base « indisponible », sans fuite d'identifiants ni de trace brute, et l'API reste en vie.
- **CA3** · Given une route avec schéma de validation, When j'envoie une entrée invalide, Then la réponse est 400 avec un message en français indiquant les champs en cause, et aucun accès aux données n'a eu lieu.
- **CA4** · Given une route protégée et aucun utilisateur courant, When je l'appelle, Then la réponse est 401 « Authentification requise. » sans accès aux données.
- **CA5** · Given un utilisateur courant injecté pour le test, When j'appelle la route des réglages avec un `user_id` différent dans le corps, les paramètres ou l'en-tête, Then ce `user_id` est ignoré ou rejeté et seules les données de l'utilisateur courant sont utilisées.
- **CA6** · Given deux utilisateurs avec leurs réglages en base réelle, When l'un lit, modifie ou supprime via son repository, Then il ne voit et n'affecte que ses données ; l'accès à une ligne de l'autre par son identifiant se comporte comme « introuvable » (404 côté API).
- **CA7** · Given un repository, When on tente une création avec un `user_id` d'un autre utilisateur, Then le `user_id` courant est imposé (ou l'opération est refusée) ; il n'existe aucune méthode de repository qui accède aux données sans `user_id`.
- **CA8** · Given une erreur interne inattendue, When elle survient dans une route, Then la réponse est 500 « Une erreur est survenue. » sans détail technique, et l'erreur est journalisée côté serveur.

## Cas limites et messages (français)

- 400 : « Données invalides. » + liste des champs ; 401 : « Authentification requise. » ; 404 : « Ressource introuvable. » ; 503 (santé) : « Base de données indisponible. ».
- Variable d'environnement obligatoire manquante (`DATABASE_URL`) : arrêt au démarrage avec « DATABASE_URL introuvable. Copiez .env.example en .env puis relancez. » (cohérent avec rgv.4).
- Le `/health` ne doit pas dépasser un délai court quand la base ne répond pas (échec plutôt que blocage).

## Décisions prises par défaut (2026-12-16)

- `/health` public, sans donnée sensible ; il vérifie la base uniquement (pas de version ni d'info d'environnement).
- Format d'erreur uniforme (code HTTP + message français + détails des champs pour le 400).
- Utilisateur absent → 401 (pas de repli sur un utilisateur par défaut, même en développement).
- Accès à la ligne d'un autre utilisateur → 404 (ne pas révéler l'existence), pas 403.
- Seul le repository des réglages est livré ; le mécanisme est générique pour les repositories suivants.
- Les routes sont préfixées `/api` sauf `/health`, qui reste à la racine pour le health check de déploiement. (À confirmer par l'archi si le proxy du front impose autre chose ; non métier, pas de label `a-confirmer`.)
- Les règles métier restent dans `packages/domain` ; l'API ne contient aucune règle de charge.

## Questions pour l'archi

- Forme du point d'injection de l'utilisateur courant (décorateur, hook, contexte de requête) et compatibilité avec Better Auth.
- Moyen de garantir l'absence d'accès hors repository (structure des paquets, règle de lint, typage).
- Intégration des schémas Zod avec Fastify, format de log, gestion de l'arrêt propre, base de test (réutiliser celle de rgv.4).

## Questions ouvertes

Aucune.
