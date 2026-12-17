# numee-xt2.3 · Créer, modifier, archiver un objectif annuel

Statut : auto-validée (mode autonome). Références PRD : §3 (glossaire « Objectif annuel »), §4.1 (US-A2, US-A1), §8.3 (multi-utilisateur), §13 (décision 6 : images stockées en local). Dépend de numee-xt2.2 (domaines). Débloque xt2.4 (vision board et liste) et xt2.6 (bilan de l'année).

## Contexte et user story

> **US-A2** · Je crée, modifie, archive un objectif (titre, domaine, description, progression en %, image).

Un objectif annuel est rattaché à une année et à un domaine, avec une progression et une image optionnelle. L'image déposée sur la tuile remplace l'emoji du domaine (US-A1). On archive plutôt que l'on supprime.

## Périmètre

- Créer, modifier, archiver (et désarchiver) un objectif de l'année.
- Champs : titre, domaine, description, progression 0-100 %, image facultative.
- Dépôt d'image sur la tuile de l'objectif (glisser-déposer) avec alternative clavier (bouton « Choisir une image »), remplacement et retrait de l'image.
- Accès depuis l'écran Année : action « Nouvel objectif » et modification d'un objectif existant. Un affichage minimal suffit ; la mise en page finale vision board / liste relève de xt2.4.

## Hors périmètre

- Vision board en tuiles, toggle liste, tri (xt2.4).
- Bilan de l'année et passage à l'année suivante (xt2.6).
- Lien objectif ↔ éléments du mois (`goal_id`) et calcul automatique de progression (aucun : la progression est saisie à la main).
- Suppression définitive d'un objectif.
- Tout `git push`.

## Critères d'acceptation

- **CA1** · Given l'écran Année, When je crée un objectif avec un titre et un domaine (description, progression et image facultatives) et valide, Then il est enregistré pour l'année affichée, avec progression 0 % et statut actif par défaut, et apparaît dans mes objectifs de l'année.
- **CA2** · Given le formulaire de création ou de modification, When le titre est vide ou composé d'espaces, ou qu'aucun domaine n'est choisi, Then l'enregistrement est refusé avec « Le titre de l'objectif est obligatoire. » ou « Choisissez un domaine pour cet objectif. », et rien n'est modifié.
- **CA3** · Given un objectif, When je modifie son titre, son domaine, sa description ou sa progression et valide, Then les changements sont conservés et relus à l'identique après rechargement ; Given une progression hors de 0-100 ou non entière, Then elle est refusée avec « La progression doit être un entier entre 0 et 100. ».
- **CA4** · Given un objectif, When je dépose une image sur sa tuile (ou la choisis via le bouton), Then elle est conservée, affichée à la place de l'emoji du domaine et relue après rechargement ; When je la remplace ou la retire, Then la nouvelle image s'affiche, ou l'emoji du domaine revient.
- **CA5** · Given un fichier déposé qui n'est pas une image JPEG, PNG, WebP ou GIF, ou qui dépasse 5 Mo, When je le dépose, Then il est refusé avec « Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum. » et l'objectif reste inchangé.
- **CA6** · Given un objectif actif, When je l'archive, Then il disparaît des objectifs actifs de l'année, reste consultable dans les objectifs archivés avec toutes ses données (image comprise), et aucune action ne le supprime définitivement ; When je le désarchive, Then il redevient actif avec sa progression et son image.
- **CA7** · Given deux utilisatrices A et B, When A crée, modifie, archive ou charge l'image d'un objectif, Then B ne voit ni ne modifie ses objectifs ni ses images ; un objectif, un domaine ou une image d'une autre est refusé comme « introuvable » (y compris choisir le domaine de B pour un objectif de A).
- **CA8** · Given l'écran de gestion des objectifs, When je l'utilise au clavier et avec un lecteur d'écran, Then toutes les actions (créer, modifier, choisir une image, retirer, archiver, désarchiver) sont atteignables, les champs ont des libellés accessibles, les erreurs sont annoncées, et la progression est exposée comme valeur numérique (AA).

## Cas limites et messages (français)

- « Le titre de l'objectif est obligatoire. »
- « Choisissez un domaine pour cet objectif. »
- « La progression doit être un entier entre 0 et 100. »
- « Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum. »
- Confirmation d'archivage : « Archiver l'objectif « {titre} » ? Vous pourrez le retrouver dans les archives. »
- État vide : « Aucun objectif pour cette année » avec action « Nouvel objectif » ; archives vides : « Aucun objectif archivé ».
- Aucun domaine existant : la création est impossible et renvoie vers la gestion des domaines (« Créez d'abord un domaine de vie. »).
- Plusieurs objectifs par domaine autorisés ; deux objectifs peuvent porter le même titre.
- Progression à 100 % : l'objectif reste actif (pas d'archivage automatique).
- Un objectif archivé n'est pas modifiable tant qu'il n'est pas désarchivé (hors désarchivage).
- Quand l'image d'un objectif est remplacée, retirée, ou l'objectif modifié avec un nouveau domaine, l'ancienne image ne reste pas accessible.

## Décisions prises par défaut (2026-12-17)

- [VISIBLE] Année : l'objectif est créé pour l'année affichée à l'écran (par défaut l'année courante) ; changer l'année d'un objectif existant n'est pas proposé ici (passage à l'année suivante = xt2.6).
- [VISIBLE] Progression : entier 0-100 saisi à la main (champ numérique + curseur), 0 par défaut ; pas de calcul automatique.
- [VISIBLE] Archivage réversible, aucune suppression définitive en v1 (conforme à « archivage plutôt que suppression »). Statuts : actif / archivé.
- [VISIBLE] Titre : 120 caractères maximum ; description : texte libre facultatif, 2000 caractères maximum.
- [VISIBLE] Image : une seule par objectif, JPEG/PNG/WebP/GIF, 5 Mo maximum, stockée en local (PRD §13) ; pas de recadrage en v1.
- [VISIBLE] Pas de limite du nombre d'objectifs par domaine ni par année.
- [VISIBLE] Les objectifs archivés suivent le domaine lors d'une suppression de domaine avec déplacement (déjà décidé en xt2.2 CA7).
- Dépôt d'image : glisser-déposer sur la tuile avec alternative clavier obligatoire (CLAUDE.md, accessibilité).

## Questions pour l'archi

- Stockage et service des fichiers (volume `uploads`, nommage, vérification du type réel du fichier, nettoyage des anciennes images, accès protégé par utilisateur).
- Endpoints, validation Zod partagée (titre, progression, domaine appartenant à l'utilisatrice) et mécanisme d'envoi multipart.
- Où vivent les règles de validation de progression (domaine pur vs schéma partagé).
- Emplacement de l'UI à ce stade, avant le vision board de xt2.4 (page Année minimale).

## Questions ouvertes

Aucune.
