# numee-rgv.8 · apps/web : socle front, thème (tokens), layout sidebar, textes FR centralisés

Statut : auto-validée (mode autonome). Références PRD : §4 (navigation), §6 (design), §7 (non fonctionnel), §8 (stack), §10.9 (a11y).
Maquette : l'artefact claude.ai n'est pas consultable depuis l'agent (contenu authentifié). La spec s'appuie sur le PRD §4 et §6 ; la mise en page sera à confronter à la maquette en revue (voir décisions).

## Contexte et user story

Tâche de socle (pas de fonctionnalité métier). Elle livre la coquille de l'application que toutes les epics suivantes rempliront, et débloque rgv.9 (auth UI) et rgv.10 (CI/Playwright).

> En tant qu'utilisatrice, je veux une application avec une barre latérale (Aujourd'hui, Semaine, Mois, Année, Suivi), une zone principale à deux colonnes et un panneau droit contextuel, dans un style crème / vert sauge cohérent, afin de naviguer facilement et au clavier entre mes horizons de planification.

## Périmètre

- Application web démarrable via `pnpm dev` et construisible.
- Navigation : 5 entrées de sidebar (Aujourd'hui, Semaine, Mois, Année, Suivi), chacune sur sa propre adresse, avec une page « à venir » minimale. Aujourd'hui est la page d'accueil par défaut.
- Layout desktop : sidebar gauche, zone principale en deux colonnes, panneau droit contextuel (vide/placeholder : calendrier, rappels, éléments à placer viendront plus tard).
- Thème : tous les tokens (couleurs, espacements, rayons, typographie) dans un seul fichier. Palette : fond crème, cartes blanches, texte gris chaud, accent unique vert sauge, trio charge (rouge, ambre, vert clair), frigo (bleu givré, contour pointillé). Aucune couleur en dur ailleurs.
- Textes UI centralisés dans un seul module (français), consommés par les composants, prêts pour une i18n ultérieure.
- Accessibilité : contraste AA, navigation clavier complète, focus visible, repères sémantiques, lien d'évitement.
- Page « introuvable » pour les adresses inconnues.

## Hors périmètre

- Contenu des écrans (Année, Mois, etc.), composants métier (tuiles, cartes de menu, jauges), calcul de charge.
- Authentification et routes protégées (rgv.9) ; appels API réels.
- Responsive mobile/tablette (desktop uniquement, PRD §4), mode sombre, bascule de langue.
- Aucun `git push`, aucun commit par cette tâche de spec.

## Critères d'acceptation

- **CA1** · Given l'application lancée, When j'ouvre la racine, Then je vois la sidebar avec exactement cinq entrées dans l'ordre Aujourd'hui, Semaine, Mois, Année, Suivi, et la page Aujourd'hui est affichée.
- **CA2** · Given la sidebar, When je clique (ou active au clavier) une entrée, Then l'adresse change, la page correspondante s'affiche dans la zone principale et seule l'entrée courante est marquée active (style vert sauge et indication accessible « page courante »).
- **CA3** · Given n'importe quelle page, When elle s'affiche en desktop, Then la zone principale présente deux colonnes et le panneau droit contextuel est présent, sans que la sidebar disparaisse.
- **CA4** · Given une adresse inconnue, When je l'ouvre, Then une page « introuvable » en français s'affiche avec un lien de retour vers Aujourd'hui, dans le même layout.
- **CA5** · Given le code source du front, When un test automatisé le parcourt, Then toutes les valeurs de couleur (hex, rgb, hsl, noms) ne figurent que dans le fichier de thème, et les couleurs de charge (rouge/ambre/vert clair) et du frigo (bleu givré, pointillé) sont exposées comme tokens nommés, non utilisés par la navigation.
- **CA6** · Given les composants du layout, When j'inspecte leurs textes visibles et libellés accessibles, Then ils proviennent tous du module de textes centralisé (aucun texte littéral dans les composants), en français.
- **CA7** · Given le clavier seul, When je tabule depuis le chargement de la page, Then le premier arrêt est un lien « Aller au contenu principal » qui place le focus sur la zone principale, l'ordre de tabulation est logique (sidebar, principal, panneau droit), et chaque élément interactif a un focus visible.
- **CA8** · Given les paires texte/fond du thème utilisées (texte sur crème, texte sur blanc, texte sur vert sauge actif, texte du frigo), When un test les évalue, Then chaque paire atteint au moins 4,5:1 (3:1 pour les grands textes et composants d'interface), et la page n'a aucune violation AA détectée par un audit automatisé.

## Cas limites et messages (français)

- Titre de document par page, ex. « Mois · Numee ».
- Page introuvable : « Cette page n'existe pas. » + lien « Retour à Aujourd'hui ».
- Pages à venir : « Cette section arrive bientôt. »
- Panneau droit vide : « Rien à afficher pour le moment. »
- Fenêtre étroite (< desktop) : pas de cassure bloquante (défilement horizontal toléré), pas d'adaptation dédiée.
- Rechargement sur une adresse profonde : la bonne page s'affiche (pas d'erreur 404 serveur en dev).
- Préférence « réduire les animations » respectée si des transitions existent.

## Décisions prises par défaut (2026-12-16)

1. Maquette inaccessible : PRD §4/§6 fait foi ; à confronter à la maquette lors de la revue de code, écarts éventuels = tâche de correction (label `a-confirmer`).
2. Page d'accueil = Aujourd'hui (horizon le plus quotidien).
3. Les cinq sections sont des pages de remplissage ; le contenu appartient à leurs epics.
4. Desktop uniquement ; pas de mode sombre en v1.
5. Rouge/ambre/vert clair et bleu givré existent comme tokens mais ne sont jamais utilisés pour la navigation ou l'accent (PRD §6).
6. Libellés de nav sans emoji dans cette tâche ; icônes/emojis laissés à la maquette lors de l'implémentation si elle les montre.
7. Test d'absence de couleur en dur (CA5) = garde-fou automatisé, pas seulement convention.

## Questions pour l'archi

- Mécanisme de token (variables CSS + config Tailwind) et structure du module de textes.
- Choix de l'outil d'audit a11y automatisé (Vitest/Playwright) et du format du test CA5.
- Proxy dev vers l'API (port/hôte) : à trancher avec rgv.5/rgv.9.

## Découpage

8 critères, périmètre cohérent d'environ une journée : pas de découpage.
