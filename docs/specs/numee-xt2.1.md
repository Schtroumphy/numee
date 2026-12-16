# numee-xt2.1 · Schéma : domaines de vie, objectifs annuels, stockage local des images

Statut : auto-validée (mode autonome). Références PRD : §3 (glossaire), §4.1 (US-A1, A2, A3), §8.3 (multi-utilisateur), §8.4 (modèle de données), §13 (décision 6, vision board).

## Contexte et user story

Tâche de données (pas d'écran). Elle pose ce sur quoi reposent la gestion des domaines (numee-xt2.2), les objectifs annuels (numee-xt2.3) et, plus tard, le menu du mois et les bilans.

> En tant qu'utilisatrice, je veux que mes domaines de vie et mes objectifs de l'année soient conservés de façon fiable, ordonnés, privés, avec une image facultative par objectif, afin de retrouver mon vision board intact d'une session et d'un déploiement à l'autre.

## Périmètre

- Domaine de vie : nom, emoji, position (PRD §8.4).
- Objectif annuel : année, domaine, titre, description, progression, chemin d'image, statut (PRD §8.4).
- Conventions communes du PRD §8.3-8.4 (appartenance à une utilisatrice, dates de création et de modification).
- Emplacement de stockage persistant des images ; seul le chemin est conservé en base (décision 6).
- Mise à jour du seed de démo avec les domaines par défaut (Santé, Voyages, Carrière, Finances, Maison, Relations) pour le compte de démo.

## Hors périmètre

- Écrans, API HTTP, envoi réel des fichiers (xt2.2, xt2.3).
- Création des domaines par défaut à l'inscription (xt2.2).
- Bilan annuel (xt2.5), liens depuis les éléments du mois (k6b.1).
- Tout `git push`.

## Critères d'acceptation

- **CA1** · Given une utilisatrice, When je crée un domaine avec un nom (emoji facultatif), Then il est conservé et lui appartient ; sans nom (vide ou espaces seuls), la création est refusée ; sans emoji, le domaine existe avec un emoji absent.
- **CA2** · Given plusieurs domaines d'une utilisatrice, When je les liste, Then ils sortent toujours dans le même ordre (leur position), et When je modifie l'ordre, Then la nouvelle séquence est relue à l'identique, sans doublon de position au sein d'une utilisatrice.
- **CA3** · Given une utilisatrice, When je crée un objectif avec année, domaine et titre, Then il est conservé avec progression 0, statut « actif », sans description ni image ; sans titre (vide ou espaces seuls), sans année ou sans domaine, la création est refusée.
- **CA4** · Given un objectif, When je lui donne une progression, Then seuls les entiers de 0 à 100 sont acceptés ; -1, 101 et 12,5 sont refusés.
- **CA5** · Given un objectif, When je change son statut, Then seules les valeurs « actif » et « archivé » sont acceptées ; un objectif archivé reste en base (et rattaché à son domaine et à son année) et peut redevenir actif.
- **CA6** · Given un domaine portant des objectifs, When je tente de le supprimer, Then la suppression est refusée avec un message explicite tant qu'il porte au moins un objectif (actif ou archivé) ; le domaine et ses objectifs sont inchangés. Un domaine sans objectif peut être supprimé.
- **CA7** · Given deux utilisatrices A et B ayant chacune des domaines et objectifs, When A lit, modifie ou supprime des données, Then elle ne voit et n'affecte jamais celles de B ; un objectif ne peut pas être rattaché au domaine d'une autre utilisatrice (refusé) ; supprimer le compte de A supprime ses domaines et objectifs sans toucher à ceux de B.
- **CA8** · Given une image d'objectif, When elle est enregistrée, Then seul son chemin relatif au dossier d'uploads est conservé en base ; un chemin absolu, contenant « .. » ou sortant du dossier d'uploads est refusé ; et Given un redéploiement (arrêt/relance des conteneurs sans suppression des volumes), Then le fichier et son chemin sont toujours là. Supprimer l'objectif ou retirer son image ne laisse pas de référence vers un fichier absent.

## Cas limites et messages (français)

- « Le nom du domaine est obligatoire. »
- « Le titre de l'objectif est obligatoire. »
- « La progression doit être un entier entre 0 et 100. »
- « Ce domaine contient encore des objectifs (actifs ou archivés) : supprimez-les ou déplacez-les d'abord. »
- « Chemin d'image invalide. »
- Deux domaines peuvent porter le même nom (non bloquant, voir décisions).
- Plusieurs objectifs peuvent coexister dans un même couple année + domaine.

## Décisions prises par défaut (2026-12-16)

Marquées [VISIBLE] quand elles changent le comportement observable.

- [VISIBLE] Statuts de l'objectif : « actif » et « archivé » uniquement. Le PRD (US-A2) parle d'archiver mais ne liste pas de valeurs ; « terminé » est inutile car 100 % de progression l'exprime. Archiver n'est pas supprimer.
- [VISIBLE] Progression : entier de 0 à 100 (US-A2 « progression en % »), défaut 0.
- [VISIBLE] Suppression d'un domaine : refusée tant qu'il porte des objectifs, plutôt que cascade (perte silencieuse du vision board) ou objectifs « sans domaine » (l'objectif doit appartenir à un domaine, §3). Option « déplacer » à traiter en xt2.2.
- [VISIBLE] Nom de domaine non unique : l'utilisatrice peut vouloir deux domaines proches ; pas de contrainte du PRD.
- [VISIBLE] Plusieurs objectifs par année et par domaine : une tuile par domaine (US-A1) est une règle d'affichage, pas de données. Le regroupement relève de xt2.3.
- Emoji facultatif au stockage ; l'affichage d'un emoji par défaut relève de l'UI.
- Position : ordre entier propre à chaque utilisatrice, sans trou ni doublon après réordonnancement.
- L'année est un entier à 4 chiffres ; pas de borne métier au-delà d'une valeur plausible.
- Domaines par défaut du seed : Santé 🌿, Voyages ✈️, Carrière 🚀, Finances 💰, Maison 🏡, Relations 💛 (PRD §3), dans cet ordre, sans doublon si le seed est relancé.
- Taille, format et validation des fichiers téléversés : traités à l'envoi (xt2.3), pas ici.

## Questions pour l'archi

- Types et contraintes de colonnes, clés étrangères (garantie qu'un objectif et son domaine appartiennent à la même utilisatrice), mécanisme de position/réordonnancement.
- Nom, emplacement et montage du volume `uploads` (volume déjà prévu par numee-rgv.3), schéma de nommage des fichiers, validation du chemin et nettoyage des fichiers orphelins.
- Cas de la suppression d'un domaine : refus applicatif ou contrainte en base.

## Questions ouvertes

Aucune.
