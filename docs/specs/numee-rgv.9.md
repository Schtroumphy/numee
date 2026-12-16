# numee-rgv.9 · UI d'authentification : inscription, connexion, déconnexion, routes protégées

Statut : auto-validée (mode autonome). Références PRD : US-X3, §6 (design), §7 (sécurité, accessibilité AA), §10.9 (a11y). S'appuie sur l'API d'auth de numee-rgv.6 et le socle front de numee-rgv.8 (layout, tokens, textes FR centralisés).

## Contexte et user story

> **US-X3 Compte.** En tant qu'utilisatrice, je veux créer un compte, me connecter avec mon e-mail et mon mot de passe, et me déconnecter, afin que mes données soient privées.

L'API d'auth existe (inscription, connexion, déconnexion, lecture de session, messages d'erreur en français, limitation de débit). Cette tâche livre les écrans et la protection des pages côté front.

## Périmètre

- Page d'inscription (nom facultatif, e-mail, mot de passe) et page de connexion (e-mail, mot de passe), sur leurs propres adresses : `/inscription` et `/connexion`.
- Action de déconnexion accessible depuis l'application connectée (sidebar).
- Garde de routes : toutes les pages de l'application (Aujourd'hui, Semaine, Mois, Année, Suivi) exigent une session ; sinon redirection vers la connexion.
- État de session partagé via TanStack Query (une seule source pour la garde, les pages d'auth et la déconnexion).
- Affichage des erreurs en français (identifiants incorrects, inscription refusée, validation, limitation de débit, erreur serveur, réseau).
- Accessibilité AA et clavier ; aucune couleur en dur (tokens) ; tous les textes dans le module de textes centralisé.

## Hors périmètre

- Réinitialisation / changement de mot de passe, vérification d'e-mail, OAuth, « se souvenir de moi », suppression de compte, gestion du profil.
- Mise en page mobile/tablette (desktop uniquement, comme rgv.8).
- Aucun `git push`, aucun commit par cette tâche de spec.

## Critères d'acceptation

- **CA1 · Garde de routes.** Given je ne suis pas connectée, When j'ouvre une page de l'application (ex. `/mois`), Then je suis redirigée vers `/connexion` en conservant la page demandée ; après connexion réussie, j'arrive sur cette page (à défaut de page demandée ou si elle n'est pas interne à l'application, sur l'accueil Aujourd'hui). Pendant la vérification de session, aucune page protégée ni la page de connexion ne clignote : un état de chargement accessible s'affiche (« Chargement… »).
- **CA2 · Page de connexion déjà connectée.** Given je suis connectée, When j'ouvre `/connexion` ou `/inscription`, Then je suis redirigée vers l'accueil (Aujourd'hui).
- **CA3 · Inscription.** Given je suis non connectée, When je soumets un nom (facultatif), un e-mail valide et un mot de passe de 8 à 128 caractères, Then le compte est créé, je suis connectée et j'arrive sur la page demandée ou, à défaut, sur l'accueil ; l'état de session est mis à jour sans rechargement.
- **CA4 · Connexion.** Given un compte existant, When je soumets le bon e-mail et le bon mot de passe, Then je suis connectée et j'arrive sur la page demandée ou, à défaut, sur l'accueil ; l'e-mail est comparé sans tenir compte de la casse ni des espaces autour (comme l'API).
- **CA5 · Validation locale.** Given un formulaire d'auth, When je le soumets avec un e-mail mal formé, un mot de passe hors 8-128 caractères (inscription), un champ obligatoire vide ou un nom de plus de 100 caractères, Then aucun appel n'est envoyé à l'API, chaque champ en cause affiche son message en français, et le focus se place sur le premier champ en erreur. Les règles proviennent des schémas Zod partagés quand ils existent.
- **CA6 · Erreurs de l'API.** Given l'API répond une erreur, When je soumets le formulaire, Then un message d'erreur en français s'affiche en haut du formulaire, sans vider l'e-mail saisi, et le mot de passe est vidé : identifiants incorrects (401) « E-mail ou mot de passe incorrect. » ; inscription refusée « Impossible de créer le compte avec ces informations. » ; 400 « Données invalides. » (avec les champs en cause s'ils sont fournis) ; 429 « Trop de tentatives. Réessayez dans quelques instants. » ; 500 ou réseau indisponible « Une erreur est survenue. ». Aucun message ne distingue « compte inexistant » de « mot de passe faux » et aucun détail technique n'est montré. Pendant l'envoi, le bouton est désactivé et indique « Connexion… » / « Création… » pour empêcher les doubles envois.
- **CA7 · Déconnexion.** Given je suis connectée, When j'active « Se déconnecter » (souris ou clavier), Then la session est fermée côté API, l'état de session et les données en cache sont vidés, et je suis redirigée vers `/connexion` ; le bouton Précédent du navigateur ne rouvre aucune page protégée (la garde me renvoie à la connexion). Si la session expire ou devient invalide (401 sur un appel), je suis aussi renvoyée à la connexion avec retour à la page courante après reconnexion.
- **CA8 · Accessibilité et design.** Given les pages d'auth et le bouton de déconnexion, When je les parcours au clavier avec un lecteur d'écran ou un audit automatisé, Then : chaque champ a un label visible associé, `autocomplete` adapté (`email`, `current-password` / `new-password`, `name`), mot de passe masqué avec option d'afficher/masquer au clavier ; chaque erreur est reliée à son champ (`aria-invalid`, `aria-describedby`) et l'erreur globale est annoncée (`role="alert"`) ; l'ordre de tabulation est logique, le focus est visible et la touche Entrée soumet ; un lien vers l'autre page (« Pas encore de compte ? S'inscrire » / « Déjà un compte ? Se connecter ») est présent ; titre de document propre (« Connexion · Numee », « Inscription · Numee ») et un `h1` par page ; contrastes AA (4,5:1) ; aucune violation AA détectée ; aucune couleur en dur (le garde-fou de rgv.8 reste vert), le rouge/ambre/vert de charge n'est jamais utilisé : les erreurs utilisent un token dédié à l'erreur distinct des tokens de charge ; tous les textes viennent du module de textes centralisé.

## Cas limites et messages (français)

- Libellés : « Nom (facultatif) », « E-mail », « Mot de passe », boutons « Créer mon compte » / « Se connecter » / « Se déconnecter », « Afficher le mot de passe » / « Masquer le mot de passe ».
- Messages de validation : « Saisissez une adresse e-mail valide. », « Le mot de passe doit contenir entre 8 et 128 caractères. », « Le nom ne peut pas dépasser 100 caractères. », « Ce champ est obligatoire. ».
- Adresse demandée externe ou malformée (ex. `?retour=https://autre.site`) : ignorée, retour à l'accueil (pas de redirection ouverte).
- Utilisatrice déjà connectée qui s'inscrit/connecte dans un autre onglet : au rechargement/focus de la fenêtre, l'état de session est revérifié.
- Rechargement de la page sur une route protégée avec session valide : la page s'affiche sans passer par la connexion.
- Pages d'auth : pas de sidebar ni de panneau droit (écran centré, simple) ; la page « introuvable » reste accessible à tous.
- Pas de mention du mot de passe oublié (hors périmètre).

## Décisions prises par défaut (2026-12-16)

1. **Adresses** `/connexion` et `/inscription` (cohérent avec les adresses françaises de rgv.8).
2. **Inscription = écran séparé** de la connexion, avec lien croisé (plus simple que des onglets, meilleure accessibilité).
3. **Nom facultatif** à l'inscription (validé dans rgv.6, spec) ; si vide, l'API gère le défaut.
4. **Retour à la page demandée** après connexion uniquement pour les adresses internes de l'application ; sinon accueil.
5. **Affichage/masquage du mot de passe** inclus (aide à la saisie, petit coût) ; pas de confirmation de mot de passe (inutile avec l'option d'affichage).
6. **Validation locale + serveur** : le serveur reste l'autorité ; les messages API sont affichés tels quels (rgv.6).
7. **Erreurs en rouge « erreur »** via un token dédié distinct des tokens de charge (PRD §6 réserve rouge/ambre/vert à la charge) ; l'archi précise la couleur en respectant l'AA.
8. **Déconnexion dans la sidebar**, en bas, avec l'e-mail ou le nom de la personne connectée affiché ; pas de menu profil en v1.
9. **Pas de « se souvenir de moi »** : durée de session fixée par l'API (30 jours glissants).
10. **Aucune donnée d'auth dans le stockage du navigateur** (la session vit dans le cookie httpOnly) ; seul l'état TanStack Query en mémoire.

## Questions pour l'archi

- Mécanisme de garde (route layout/loader ou composant), structure de la requête de session (clé, durée de fraîcheur, revalidation au focus), vidage du cache à la déconnexion.
- Client HTTP des appels `/api/auth/*` et traduction des erreurs vers les messages FR centralisés ; transmission des cookies via le proxy de dev.
- Réutilisation des schémas Zod partagés de `packages/shared` (ajout si absents) et token d'erreur dans le thème.
- Tests : Testing Library pour les formulaires et la garde, audit a11y automatisé, scénario Playwright connexion/déconnexion (rgv.10).

## Découpage

8 critères, périmètre cohérent d'environ une journée : pas de découpage.
