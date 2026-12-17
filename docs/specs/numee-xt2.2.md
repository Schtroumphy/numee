# numee-xt2.2 · Gérer mes domaines de vie

Statut : auto-validée (mode autonome). Références PRD : §3 (glossaire), §4.1 (US-A3), §8.3 (multi-utilisateur), §13. Dépend de numee-xt2.1 (domaines et seed déjà posés).

## Contexte et user story

> **US-A3** · En tant qu'utilisatrice, je gère mes domaines de vie (nom, emoji, ordre), afin que mes objectifs, mon menu du mois et mes frigos reflètent ma façon de découper ma vie.

Les domaines par défaut (Santé 🌿, Voyages ✈️, Carrière 🚀, Finances 💰, Maison 🏡, Relations 💛) existent dès la première connexion.

## Périmètre

- Écran de gestion des domaines : liste ordonnée, création, renommage, changement d'emoji, réordonnancement, suppression.
- Création des domaines par défaut à l'inscription (le seed de démo les a déjà, xt2.1).
- Suppression avec gestion des objectifs rattachés (option « déplacer », annoncée en xt2.1).

## Hors périmètre

- Objectifs annuels eux-mêmes (xt2.3), éléments du mois et frigo (k6b.1), bilans (xt2.5).
- Tout `git push`.

## Critères d'acceptation

- **CA1** · Given une nouvelle utilisatrice qui s'inscrit, When son compte est créé, Then elle possède les 6 domaines par défaut, dans l'ordre Santé, Voyages, Carrière, Finances, Maison, Relations, avec leur emoji ; une utilisatrice déjà inscrite n'en reçoit pas de doublon.
- **CA2** · Given mes domaines, When j'ouvre la gestion des domaines, Then je les vois dans mon ordre avec emoji et nom ; Given aucun domaine, Then je vois « Aucun domaine pour l'instant » et une action pour en créer un.
- **CA3** · Given le formulaire de création, When je saisis un nom (emoji facultatif) et valide, Then le domaine apparaît en dernière position ; Given un nom vide ou d'espaces seuls, Then la création est refusée avec « Le nom du domaine est obligatoire. ».
- **CA4** · Given un domaine, When je modifie son nom ou son emoji, Then le changement est conservé et visible partout où le domaine est affiché ; un nom vide est refusé (même message) ; je peux retirer l'emoji.
- **CA5** · Given plusieurs domaines, When je change l'ordre (glisser-déposer ou boutons « monter / descendre » au clavier), Then le nouvel ordre est conservé et relu à l'identique après rechargement.
- **CA6** · Given un domaine sans objectif, When je le supprime et confirme, Then il disparaît et les positions restantes restent continues.
- **CA7** · Given un domaine portant des objectifs, When je tente de le supprimer, Then on me propose de déplacer ses objectifs vers un autre domaine de mon choix puis de le supprimer ; tant que je ne choisis pas de destination, rien n'est modifié ; après confirmation, les objectifs (actifs et archivés) sont dans le domaine choisi et le domaine est supprimé. Si c'est mon seul domaine et qu'il porte des objectifs, la suppression est refusée avec le message ci-dessous.
- **CA8** · Given deux utilisatrices A et B, When A gère ses domaines, Then elle ne voit ni ne modifie ceux de B ; toute tentative sur un domaine d'une autre est refusée comme « introuvable ». L'écran est utilisable au clavier, avec libellés accessibles (AA).

## Cas limites et messages (français)

- « Le nom du domaine est obligatoire. »
- « Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer. »
- « Impossible de supprimer votre seul domaine tant qu'il contient des objectifs. »
- Confirmation de suppression : « Supprimer le domaine « {nom} » ? »
- Deux domaines peuvent porter le même nom.
- Supprimer son dernier domaine (sans objectif) est permis ; l'écran affiche alors l'état vide.
- Les domaines par défaut sont des domaines comme les autres : modifiables et supprimables.

## Décisions prises par défaut (2026-12-17)

- [VISIBLE] Suppression avec objectifs : on propose de les déplacer vers un autre domaine plutôt que de refuser sèchement (suite de la décision xt2.1) ; jamais de suppression en cascade.
- [VISIBLE] Les domaines par défaut ne sont pas protégés : le PRD dit « personnalisable » sans exception.
- [VISIBLE] Pas de limite du nombre de domaines ; nom limité à une longueur raisonnable (40 caractères, limite déjà fixée par le schéma de xt2.1), emoji unique facultatif.
- [VISIBLE] Nouveau domaine ajouté en dernière position.
- [VISIBLE] Pas de recréation automatique des domaines par défaut après suppression : ils ne sont créés qu'à l'inscription.
- Réordonnancement : glisser-déposer avec alternative clavier obligatoire (accessibilité, CLAUDE.md).
- Éléments du mois et frigo rattachés à un domaine supprimé : cas traité par k6b.1 (non encore existant ici) ; à cette tâche de l'archi de prévoir la compatibilité.

## Questions pour l'archi

- Où et comment créer les domaines par défaut à l'inscription (mécanisme d'hook Better Auth, transaction, idempotence), en réutilisant la liste du seed.
- Endpoints, validation et opération atomique « déplacer les objectifs puis supprimer ».
- Mécanisme de réordonnancement (position sans trou ni doublon, concurrence).
- Où vit la règle « un seul domaine restant » (domaine pur vs service).

## Questions ouvertes

Aucune.
