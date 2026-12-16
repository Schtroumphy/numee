# numee-rgv.4 · packages/db : schéma de base, migrations, seed de démo

Statut : auto-validée (mode autonome). Références PRD : §8.3 (multi-utilisateur), §8.4 (modèle de données), §5.5 (dates), §13 (décisions).

## Contexte et user story

Tâche d'infrastructure (pas d'écran). Elle pose le socle de données sur lequel s'appuieront l'API (numee-rgv.5) et l'authentification.

> En tant que développeuse de Numee, je veux un schéma de base versionné (utilisateurs et réglages), des migrations rejouables et un jeu de données de démo, afin de développer chaque epic sur une base cohérente, multi-utilisateur dès le départ.

## Périmètre

- Tables `users` et `user_settings` (§8.4) ; les tables d'authentification de Better Auth sont hors périmètre (tâche auth).
- Conventions communes (§8.3-8.4) : `id` en UUID v7, `user_id` non nul, indexé et clé étrangère vers `users` sur toute table métier, `created_at` et `updated_at`.
- `user_settings` : timezone, jour de début de semaine, jour du bilan, seuil de charge, points de charge par type (JSON), avec valeurs par défaut du PRD (§5.1, §5.5, §13).
- Commandes `pnpm db:migrate` et `pnpm db:seed`, idempotentes.
- Seed de démo : un compte de démo avec ses réglages par défaut. Les domaines par défaut et le mois exemple s'ajouteront « au fil des epics », quand leurs tables existeront.
- Export du schéma et des types depuis `packages/db` pour les autres paquets.

## Hors périmètre

- Les autres tables du §8.4 (créées par leur epic).
- Better Auth, repositories et test d'isolation sur données métier (numee-rgv.5 et auth).
- Row Level Security (le schéma doit seulement ne pas l'empêcher).
- Sauvegarde/restauration (numee-c9g.2). Aucun `git push`.

## Critères d'acceptation

- **CA1** · Given Postgres démarré et `.env` renseigné, When je lance `pnpm db:migrate` sur une base vide, Then les tables `users` et `user_settings` existent avec leurs contraintes et index, et la commande retourne 0.
- **CA2** · Given une base déjà migrée, When je relance `pnpm db:migrate`, Then rien n'est modifié et la commande retourne 0.
- **CA3** · Given une ligne insérée sans `id` dans chaque table, When je lis `id`, Then c'est un UUID de version 7 ; et `created_at` est renseigné, `updated_at` est mis à jour lors d'une modification.
- **CA4** · Given `user_settings`, When j'insère un utilisateur sans réglages explicites, Then les valeurs par défaut du PRD s'appliquent (fuseau Europe/Paris, semaine commençant le lundi, jour de bilan dimanche, seuil de charge 12, points par défaut de 1 pour chaque type d'élément du §5.1) ; `user_id` est non nul, unique (un seul jeu de réglages par utilisateur), indexé, et supprime en cascade avec l'utilisateur.
- **CA5** · Given `users`, When j'insère deux utilisateurs avec le même email (insensible à la casse), Then la seconde insertion est refusée.
- **CA6** · Given une base migrée, When je lance `pnpm db:seed`, Then un compte de démo et ses réglages existent ; relancer le seed ne crée aucun doublon.
- **CA7** · Given `DATABASE_URL` absent ou base injoignable, When je lance `db:migrate` ou `db:seed`, Then la commande échoue (code non nul) avec un message en français explicite, sans trace brute.
- **CA8** · Given un test d'intégration sur base réelle, When il crée deux utilisateurs avec leurs réglages, Then chacun ne retrouve que les siens via `user_id`, et la suppression d'un utilisateur ne touche pas les données de l'autre.

## Cas limites et messages (français)

- Variable manquante : « DATABASE_URL introuvable. Copiez .env.example en .env puis relancez. »
- Base injoignable : « Connexion à la base impossible. Postgres est-il démarré (pnpm dev) ? »
- Seed lancé avant migration : « Base non migrée. Lancez d'abord pnpm db:migrate. »
- Le seed ne doit jamais s'exécuter en production (refus explicite si `NODE_ENV=production`).

## Décisions prises par défaut (2026-12-16)

- Réglages par défaut : Europe/Paris, lundi, bilan le dimanche, seuil 12 (PRD §5.1). Fuseau, premier jour et jour du bilan ne sont pas chiffrés au PRD : défauts raisonnables pour une utilisatrice francophone.
- Points par défaut (JSON) : 1 pour rendez-vous perso, sortie, tâche et sport ; l'événement externe (1 par tranche de 2 h) est une règle de calcul du domaine, non stockée comme constante.
- Unicité de l'email insensible à la casse ; `name` facultatif.
- Seed minimal maintenant ; extension par chaque epic (domaines par défaut, mois exemple).
- Mot de passe du compte de démo : géré par la tâche d'auth ; ici le compte est créé sans identifiants de connexion (à compléter lors de l'auth). Étiquette `a-confirmer` non nécessaire.
- Règles métier (calcul de charge) restent dans `packages/domain` ; la base ne stocke que les paramètres.

## Questions pour l'archi

- Choix de la génération UUID v7 (côté application ou base), du mécanisme de mise à jour de `updated_at`, de la contrainte d'unicité insensible à la casse, et de l'articulation avec les tables Better Auth (`users`).
- Stratégie de tests d'intégration (base dédiée ou transaction) pour CA8.

## Questions ouvertes

Aucune.
