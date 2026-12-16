# numee-rgv.6 · Authentification : inscription, connexion, déconnexion

Statut : auto-validée (mode autonome). Références PRD : US-X3, §8 (Better Auth), §8.3 (multi-utilisateur), sécurité (§7 : mots de passe hachés argon2, cookie httpOnly, isolation). ADR 0004 (`users` = table Better Auth) et 0005 (résolveur de session injectable, `user_settings` créée à l'inscription).

## Contexte et user story

> **US-X3 Compte.** En tant qu'utilisatrice, je veux créer un compte, me connecter avec mon e-mail et mon mot de passe, et me déconnecter, afin que mes données soient privées et protégées de celles des autres utilisateurs.

Cette tâche branche l'authentification réelle sur l'API livrée en rgv.5 : elle fournit le résolveur de session qui remplace le résolveur par défaut (toujours « non authentifié »). L'écran d'authentification relève de rgv.9.

## Périmètre

- Inscription (nom, e-mail, mot de passe), connexion (e-mail, mot de passe), déconnexion.
- Mot de passe stocké uniquement haché (argon2) ; jamais en clair ni dans les journaux.
- Session stockée en base, portée par un cookie inaccessible au JavaScript du navigateur.
- Lecture de l'utilisateur courant depuis la session pour toutes les routes protégées (réponse 401 sans session valide).
- Création des réglages par défaut (`user_settings`) à l'inscription, de façon atomique avec la création du compte.
- Messages d'erreur en français, génériques (pas d'énumération de comptes).
- Tests d'intégration sur Postgres Docker, dont l'isolation entre deux utilisateurs avec de vraies sessions.

## Hors périmètre

- Écrans et routes protégées côté front (rgv.9).
- Réinitialisation / changement de mot de passe, vérification d'e-mail, OAuth, double authentification, « se souvenir de moi », gestion des appareils.
- Limitation du débit (rate limiting) : noté comme suite possible, voir décisions.
- Suppression de compte.
- Aucun `git push`.

## Critères d'acceptation

- **CA1 · Inscription.** Given un e-mail jamais utilisé et un mot de passe valide, When je m'inscris, Then un compte est créé, je suis connectée (cookie de session posé) et la réponse ne contient ni mot de passe ni empreinte.
- **CA2 · Réglages par défaut.** Given une inscription réussie, When elle se termine, Then une ligne `user_settings` aux valeurs par défaut existe pour ce compte (lecture via `GET /me/settings` en 200) ; si cette création échoue, aucun compte n'est créé (tout ou rien).
- **CA3 · Mot de passe haché.** Given un compte créé, When j'inspecte la base, Then le mot de passe n'apparaît qu'haché en argon2 (jamais en clair) et il est absent des réponses et des journaux.
- **CA4 · Connexion.** Given un compte existant, When je me connecte avec le bon e-mail et le bon mot de passe, Then une session est enregistrée en base et un cookie `httpOnly` (`SameSite=Lax`, `Secure` hors développement local) est posé ; l'appel d'une route protégée avec ce cookie répond 200.
- **CA5 · Erreurs génériques.** Given un e-mail inconnu ou un mauvais mot de passe, When je me connecte, Then la réponse est 401 avec le même message dans les deux cas : « E-mail ou mot de passe incorrect. », sans indiquer si le compte existe.
- **CA6 · Inscription refusée sans fuite.** Given un e-mail déjà inscrit, When je m'inscris, Then la réponse ne confirme pas l'existence du compte (message générique « Impossible de créer le compte avec ces informations. », aucune session créée, compte existant inchangé) ; given une entrée invalide (e-mail mal formé, mot de passe trop court), Then 400 « Données invalides. » avec les champs en cause.
- **CA7 · Déconnexion et routes protégées.** Given une session ouverte, When je me déconnecte, Then la session est supprimée en base, le cookie est effacé et le même cookie rejoué sur une route protégée répond 401 « Authentification requise. » ; sans cookie, cookie falsifié ou session expirée, une route protégée répond aussi 401 sans accès aux données.
- **CA8 · Isolation.** Given deux utilisatrices A et B avec leurs réglages et leurs sessions réelles, When chacune appelle les routes protégées (y compris avec le `user_id` de l'autre dans le corps, l'URL ou un en-tête), Then chacune ne voit et ne modifie que ses données, et l'identité vient toujours de la session.

## Cas limites et messages (français)

- Mot de passe : 8 caractères minimum, 128 maximum ; pas d'autre règle de composition. E-mail : format valide, 254 caractères max, comparé sans tenir compte de la casse et des espaces autour. Nom : 1 à 100 caractères.
- Messages : « E-mail ou mot de passe incorrect. » (connexion), « Impossible de créer le compte avec ces informations. » (inscription refusée), « Données invalides. » (400), « Authentification requise. » (401), « Une erreur est survenue. » (500, sans détail technique).
- Aucun message ni code ne distingue « compte inexistant » de « mot de passe faux » (y compris en délai de réponse approximatif : le traitement du mot de passe est effectué dans les deux cas).
- Le front de rgv.9 affichera ces messages tels quels.
- Variable obligatoire manquante (secret de signature des sessions) : arrêt au démarrage avec un message français explicite, valeur documentée dans `.env.example` (jamais de secret par défaut en production).
- Deux inscriptions simultanées avec le même e-mail : une seule réussit, l'autre reçoit le message générique.

## Décisions prises par défaut (2026-12-16)

- **Mot de passe** : minimum 8, maximum 128 caractères (recommandation courante, évite les saisies abusives). Aucune règle de composition.
- **Durée de session** : 30 jours glissants, sinon expiration ; l'expiration est vérifiée côté serveur (401).
- **E-mail non vérifié autorisé** : le PRD ne prévoit ni envoi d'e-mails ni vérification en v1 ; l'utilisatrice est connectée dès l'inscription.
- **Pas de réinitialisation de mot de passe** en v1 (hors PRD, nécessite l'envoi d'e-mails). Notée comme suite possible.
- **Inscription ouverte** (pas d'invitation) : le PRD vise l'usage personnel mais multi-utilisateur ; app exécutée en local, risque limité.
- **Pas d'énumération de comptes** : messages et comportements identiques, voir CA5, CA6.
- **Cookie** : `httpOnly`, `SameSite=Lax`, `Secure` dès que l'application est servie en HTTPS (hors développement local).
- **Rate limiting** inclus (ADR 0007 §11) : par IP, `X-Real-IP` cru seulement depuis un proxy de confiance (`AUTH_TRUSTED_PROXIES`).
- **LIMITE ACCEPTÉE (`a-confirmer`)** : l'inscription ouverte sans vérification d'e-mail permet l'énumération de comptes (200 + cookie pour un e-mail libre, 422 pour un e-mail pris) ; compensée par la limitation de débit par IP (ADR 0007 §14).
- **Routes `/auth` exposées** : sign-up/email, sign-in/email, sign-out, get-session ; le reste répond 404 ; les corps de succès ne contiennent que id, e-mail, nom.
- **Réglages par défaut** : valeurs de la table `user_settings` (rgv.4, PRD §5.1) ; fuseau et jour de bilan modifiables ensuite via `/me/settings`.
- `users` est la table Better Auth (ADR 0004) ; le « nom » est demandé à l'inscription.
- Routes d'authentification publiques, exposées sous `/api` par le proxy comme le reste (ADR 0005 §5).

## Questions pour l'archi

- Intégration de Better Auth avec Fastify (montage du handler), contrat du `resolveSession` injectable et paramétrage argon2 (le défaut de Better Auth est scrypt : choisir et consigner en ADR le branchement argon2).
- Création atomique du compte et de `user_settings` (hook, transaction) ; tables d'auth à ajouter au schéma Drizzle et à `cleanData`.
- Protection CSRF (origines de confiance) pour les requêtes avec cookie, origines autorisées via variable d'environnement.
- Gestion du secret de session et de l'URL de base dans `env.ts` / `.env.example` / compose.
- Respect des schémas Zod partagés pour les corps d'inscription et de connexion (messages français), traduction des erreurs Better Auth vers le format d'erreur uniforme.
