# numee-xt2.4 · Vision board et liste des objectifs

Statut : auto-validée (mode autonome). Références PRD : §3 (glossaire « Objectif annuel »), §4.1 (US-A1), §7 (design : un seul accent vert sauge, rouge/ambre/vert réservés à la charge), §8.3 (multi-utilisateur). Dépend de numee-xt2.3 (objectifs annuels, livré). Fidèle à la maquette Année.

## Contexte et user story

> **US-A1** · Je vois mes objectifs de l'année sous forme de tuiles, une par domaine. Chaque tuile affiche l'emoji du domaine en grand, le titre de l'objectif et une barre de progression vert sauge. Si une image est déposée, elle remplace l'emoji. Un toggle bascule entre vision board et liste.

xt2.3 a livré la gestion des objectifs avec un affichage minimal. Cette tâche en fait l'écran Année définitif : vision board en tuiles et vue liste.

## Périmètre

- Vision board : objectifs actifs de l'année affichée, regroupés par domaine, sous forme de tuiles.
- Tuile : emoji du domaine en grand (ou image de l'objectif), titre, barre de progression vert sauge avec pourcentage.
- Vue liste : mêmes objectifs en lignes (emoji ou vignette, titre, domaine, progression).
- Toggle vision board / liste, avec mémorisation du choix.
- Les actions de xt2.3 (créer, modifier, image, archiver) restent accessibles depuis les deux vues.

## Hors périmètre

- Bilan de l'année et passage à l'année suivante (xt2.6).
- Tri personnalisé, filtres, glisser-déposer pour réordonner les tuiles.
- Lien objectif ↔ éléments du mois, calcul automatique de progression.
- Gestion des domaines (xt2.2) et règles de création/validation (xt2.3), inchangées.
- Tout `git push`.

## Critères d'acceptation

- **CA1** · Given des objectifs actifs pour l'année affichée, When j'ouvre l'écran Année, Then le vision board est la vue par défaut et chaque objectif y est une tuile affichant l'emoji de son domaine en grand, son titre et une barre de progression vert sauge avec le pourcentage ; les objectifs archivés ou d'une autre année n'y figurent pas.
- **CA2** · Given un objectif avec une image, When je vois sa tuile (ou sa ligne en liste), Then l'image remplace l'emoji ; When l'image est retirée, Then l'emoji du domaine revient.
- **CA3** · Given des objectifs répartis sur plusieurs domaines, When j'affiche le vision board, Then les tuiles sont regroupées par domaine, dans l'ordre des domaines défini en xt2.2, avec le nom du domaine en intitulé de groupe ; les domaines sans objectif actif n'affichent pas de groupe.
- **CA4** · Given l'écran Année, When j'active le toggle « Liste », Then les mêmes objectifs s'affichent en lignes avec emoji (ou vignette), titre, domaine et barre de progression ; When j'active « Vision board », Then je reviens aux tuiles ; le choix est conservé après rechargement.
- **CA5** · Given l'une ou l'autre vue, When j'utilise les actions de xt2.3 (nouvel objectif, modifier, choisir/retirer une image, archiver, voir les archives), Then elles restent disponibles et, une fois effectuées, la vue affichée est mise à jour sans changer de mode.
- **CA6** · Given une progression de 0 %, 50 % ou 100 %, When la barre s'affiche, Then sa longueur correspond au pourcentage, la valeur numérique est lisible, et la barre reste vert sauge à toute valeur (jamais rouge, ambre ou vert de charge).
- **CA7** · Given deux utilisatrices A et B, When A ouvre l'écran Année, Then elle ne voit que ses objectifs, domaines et images, jamais ceux de B.
- **CA8** · Given l'écran Année, When je l'utilise au clavier et avec un lecteur d'écran, Then le toggle est atteignable et expose son état (vue active), chaque tuile ou ligne est atteignable et annonce titre, domaine et progression en valeur numérique, les images ont un texte alternatif (le titre), les contrastes respectent AA, et la mise en page reste utilisable à toute largeur de fenêtre desktop.

## Cas limites et messages (français)

- Aucun objectif actif pour l'année : « Aucun objectif pour cette année » avec action « Nouvel objectif » (identique dans les deux vues).
- Aucun domaine : « Créez d'abord un domaine de vie. » avec lien vers la gestion des domaines.
- Titre très long : tronqué visuellement sur la tuile (titre complet accessible via info-bulle et lecteur d'écran), sans casser la grille.
- Image qui ne se charge pas : retour à l'emoji du domaine.
- Plusieurs objectifs dans un même domaine : plusieurs tuiles dans le même groupe.
- Libellés du toggle : « Vision board » et « Liste ».
- Progression à 100 % : barre pleine, objectif reste actif.

## Décisions prises par défaut (2026-12-17)

- [VISIBLE] « Une tuile par domaine » (PRD) est interprété comme une tuile par objectif, regroupée par domaine, car un domaine peut avoir plusieurs objectifs (décidé en xt2.3). La tuile reprend l'emoji du domaine de l'objectif.
- [VISIBLE] Vue par défaut : vision board ; le dernier choix du toggle est mémorisé par utilisatrice sur l'appareil.
- [VISIBLE] Ordre : groupes selon l'ordre des domaines ; au sein d'un groupe, ordre de création (plus ancien d'abord).
- [VISIBLE] Les archivés ne sont pas dans les vues ; ils restent dans l'écran d'archives de xt2.3.
- [VISIBLE] Pas de mise en avant de la description dans la tuile (visible à la modification).
- La barre de progression utilise uniquement l'accent vert sauge (PRD §7), sans seuils de couleur.
- Clic ou activation clavier sur une tuile/ligne ouvre la modification de l'objectif (xt2.3).

## Questions pour l'archi

- Stockage de la préférence de vue (local à l'appareil vs serveur).
- Composant de barre de progression (rôle accessible, token de couleur) et réutilisation éventuelle ailleurs.
- Fournir les objectifs avec emoji/ordre du domaine en une requête, ou jointure côté client.
- Chargement des images (taille, vignettes, lazy loading).

## Questions ouvertes

Aucune.
