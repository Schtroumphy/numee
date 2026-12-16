# numee-k4g.1 · Domaine : score de charge, capacité, niveaux, alerte d'enchaînement

Statut : auto-validée (mode autonome). Références PRD : §5.1 (score de charge), §3 (glossaire : Charge, Jour off, Frigo), §13 (décision 1 : points réglés à la création, 0 à 5), US-S5, US-M5, US-T4, US-X2. Débloque numee-k4g.7 (jauge) et numee-k6b.6 (semaines du mois).

## Contexte et user story

> En tant qu'utilisatrice, je veux que chaque semaine ait un score de charge comparé à ma capacité réelle (jours off déduits), avec un niveau vert / ambre / rouge et une alerte quand deux semaines rouges s'enchaînent, afin de ne pas me surcharger.

Ce sont des règles métier pures : mêmes entrées, même résultat, sans accès à la base ni à l'horloge.

## Périmètre

- Points d'un élément (perso : points saisis ; événement externe : selon la durée).
- Score d'une semaine (somme des points).
- Capacité d'une semaine (seuil et jours off).
- Niveau de charge (vert, ambre, rouge) et pourcentage de remplissage.
- Détection de l'alerte d'enchaînement (deux semaines rouges d'affilée) et désignation de la semaine d'arrivée proposée.

## Hors périmètre

- Persistance, API, écrans (jauge, couleurs, bandeau d'alerte : k4g.7, k6b.6).
- Figer la charge prévue en début de semaine et calculer la charge réelle au bilan (§5.1, dernière puce) : consomment ce calcul mais relèvent d'autres tâches.
- Choix de l'élément « le moins prioritaire » à déplacer et déplacement effectif (le calcul ne fait que détecter l'alerte et la semaine la plus légère du mois ; voir Décisions).
- Réglage des points par type (déjà livré avec les réglages utilisateur) : ici, on ne fait que le consommer.

## Critères d'acceptation

Convention : capacité = seuil × (jours ouvrés non off ÷ jours ouvrés) ; pourcentage = score ÷ capacité.

- **CA1 · Points d'un élément.** Given un élément perso (rendez-vous, sortie, tâche, séance de sport) avec des points saisis de 0 à 5, When on calcule ses points, Then il rapporte exactement cette valeur, quel que soit son type (un sport à 0 reste à 0, un rendez-vous réglé à 3 rapporte 3). Given un événement externe, When on calcule ses points, Then il rapporte 1 point par tranche de 2 h entamée : 0 min → 0 ; 1 min → 1 ; 1 h → 1 ; 2 h → 1 ; 2 h 01 → 2 ; 4 h → 2 ; 4 h 01 → 3 ; 6 h → 3.
- **CA2 · Score d'une semaine.** Given une semaine contenant : un rendez-vous à 1, une sortie à 2, une tâche à 0, un sport à 0 et un événement externe de 3 h, When on calcule son score, Then il vaut 5 (1 + 2 + 0 + 0 + 2). Given une semaine sans aucun élément, Then son score vaut 0. Les éléments au frigo, ou non placés dans la semaine, ne comptent pas (le calcul ne reçoit que les éléments de la semaine).
- **CA3 · Capacité et jours off.** Given le seuil par défaut 12 et une semaine de 5 jours ouvrés dont 0 off, When on calcule la capacité, Then elle vaut 12. Given 5 jours ouvrés dont 1 off, Then 9,6 (12 × 4 ÷ 5), sans arrondi. Given 3 jours ouvrés dont 1 off, Then 8 (12 × 2 ÷ 3). Given 5 jours ouvrés dont 5 off, Then 0. Un jour off réduit la capacité et n'ajoute aucun point.
- **CA4 · Seuil propre à chaque utilisatrice.** Given une utilisatrice sans réglage personnalisé, When on calcule la capacité d'une semaine complète, Then le seuil est 12. Given deux utilisatrices, l'une à seuil 20 et l'autre à seuil 8, avec le même score de 10 sur une semaine complète, When on calcule leur niveau, Then la première est verte (50 %) et la seconde rouge (125 %).
- **CA5 · Niveaux et bornes.** Given une capacité de 100 (seuil 100, semaine complète), When le score vaut 69 (69 %), Then le niveau est vert ; 70 (70 %) → ambre ; 100 (100 %) → ambre ; 101 (101 %) → rouge. Given le seuil par défaut 12 en semaine complète, Then 0 → vert, 8 (66,7 %) → vert, 9 (75 %) → ambre, 12 (100 %) → ambre, 13 (108,3 %) → rouge. Given une capacité réduite à 9,6 (un jour off sur 5), Then 6 (62,5 %) → vert, 7 (72,9 %) → ambre, 9 → ambre, 10 (104,2 %) → rouge. Le pourcentage est exposé non arrondi avec le niveau, pour que l'affichage décide de son propre arrondi sans fausser le niveau.
- **CA6 · Semaine sans capacité.** Given une semaine dont la capacité est 0 (tous les jours ouvrés sont off, ou aucun jour ouvré), When le score vaut 0, Then le niveau est vert (rien à porter) ; When le score est supérieur à 0, Then le niveau est rouge (toute charge dépasse une capacité nulle). Aucune division par zéro n'est possible ni aucune valeur non numérique renvoyée ; le pourcentage est alors absent plutôt qu'infini.
- **CA7 · Alerte d'enchaînement.** Given une suite de semaines consécutives (sans trou) évaluées chacune avec son propre niveau, When une semaine est rouge et la semaine immédiatement précédente est rouge aussi, Then l'alerte d'enchaînement est levée pour cette semaine (la seconde de la paire). Exemples : [rouge, rouge] → alerte sur la 2e ; [rouge, rouge, verte] → alerte sur la 2e seulement, la 3e verte n'en a pas ; [rouge, verte, rouge] → aucune alerte (rouge isolée) ; [rouge] → aucune ; [ambre, rouge] et [rouge, ambre] → aucune ; [rouge, rouge, rouge] → alertes sur la 2e et sur la 3e (chaque semaine rouge précédée d'une rouge) ; [rouge, rouge, verte, rouge, rouge] → alertes sur la 2e et la 5e. Given deux semaines rouges non adjacentes dans le calendrier (une semaine intermédiaire absente de la suite), Then pas d'alerte : une semaine sans donnée interrompt l'enchaînement.
- **CA8 · Proposition de déplacement.** Given une alerte levée sur une semaine du mois, When on cherche la semaine d'arrivée proposée, Then c'est la semaine la plus légère du mois (plus petit pourcentage de remplissage) ; en cas d'égalité, la plus proche dans le temps de la semaine en alerte, puis la plus tôt ; la semaine en alerte n'est jamais proposée comme arrivée. Given un mois dont toutes les autres semaines sont aussi rouges, Then la plus légère des rouges est quand même proposée (l'utilisatrice reste libre d'ignorer). Given un mois sans autre semaine que celle en alerte, Then aucune destination n'est proposée et l'alerte s'affiche sans proposition de déplacement. Une semaine à capacité nulle et score 0 compte comme 0 % ; une semaine à capacité nulle et score > 0 compte comme la plus chargée.

## Cas limites et messages

- Les libellés affichés par l'interface sont fournis ailleurs (k4g.7), mais le vocabulaire est fixé par le PRD : vert « Légère », ambre « Presque chargée », rouge « Chargée » (US-S5). Message d'alerte attendu côté écran : « Deux semaines chargées d'affilée. Déplacer un élément vers la semaine la plus légère du mois ? » avec les actions « Déplacer » et « Ignorer ».
- Points hors 0-5 pour un élément perso : le domaine ne les corrige pas silencieusement ; la validation se fait déjà à la saisie (schéma partagé, bornes 0 à 5). Un nombre négatif ou non entier en entrée du calcul est une erreur de programmation, pas un cas métier.
- Durée d'un événement externe négative ou inconnue : hors règle métier, rejetée à l'entrée du calcul ; un événement sans durée (sans heure de fin) est traité par l'appelant.
- Événement externe sur plusieurs jours : ses points suivent sa durée totale sur la semaine considérée, sans plafond.
- Seuil ≤ 0 : invalide (déjà refusé par les réglages, seuil strictement positif).
- Résultats déterministes et sans arrondi intermédiaire ; seul l'affichage arrondit.

## Décisions prises par défaut (2026-12-16)

Les décisions marquées [VISIBLE] changent le comportement affiché.

1. [VISIBLE] Bornes inclusives : 70 % exactement est ambre, 100 % exactement est ambre, rouge dès qu'on dépasse 100 % (lecture littérale du PRD : « vert < 70 % », « ambre de 70 % à 100 % », « rouge au-delà »).
2. [VISIBLE] Capacité non arrondie (9,6 reste 9,6) et comparaison exacte : le niveau ne dépend jamais d'un pourcentage arrondi pour l'affichage.
3. [VISIBLE] Semaine à capacité nulle : vert si score 0, rouge sinon. Le PRD ne le prévoit pas ; c'est le choix le plus sûr (ne pas masquer une charge alors qu'il n'y a plus de capacité, ne pas alarmer une semaine vide).
4. [VISIBLE] Événement externe : tranches de 2 h entamées, donc 0 min → 0 point, jusqu'à 2 h → 1, 2 h 01 → 2. Le PRD dit « arrondi au supérieur » ; on applique le plafond mathématique, 0 min donnant 0 (cohérent avec « 0 point ignoré »).
5. [VISIBLE] Alerte portée par la seconde semaine d'une paire de rouges, et reconduite à chaque rouge suivante d'une chaîne (3 rouges → 2 alertes). Alternative écartée : une seule alerte par chaîne ; elle masquerait une 3e semaine rouge. L'écran peut dédupliquer si besoin.
6. [VISIBLE] « D'affilée » = semaines calendaires adjacentes ; une semaine absente de la suite interrompt l'enchaînement. Les semaines sont comparées d'un mois à l'autre (la chaîne peut enjamber deux mois) ; seule la recherche de la semaine d'arrivée est limitée au mois.
7. [VISIBLE] Semaine d'arrivée : la plus légère en pourcentage de remplissage (et non en points bruts, pour tenir compte des jours off), égalité départagée par proximité puis par date. Le PRD dit seulement « la plus légère du mois ».
8. Le choix de « l'élément le moins prioritaire » est hors périmètre de ce calcul : il dépend des priorités (§5.2) et sera traité avec l'écran d'alerte.
9. « Jours ouvrés » est une donnée d'entrée de la semaine (nombre de jours travaillés et nombre parmi eux marqués off), pas une règle codée en dur ; le PRD ne fixe pas lesquels sont ouvrés.
10. Points d'un élément perso : la valeur de l'élément fait foi, les points par défaut du type ne servent qu'à pré-remplir le formulaire (§5.1, décision 1 du §13). Le calcul de charge ne les relit donc pas.
11. Couverture de test du domaine ≥ 90 % (règle projet), chaque critère ci-dessus couvert par au moins un test, bornes comprises.

## Questions pour l'archi

- Forme des entrées et sorties du calcul, représentation de la durée des événements externes, format de la suite de semaines pour l'alerte, gestion d'une entrée invalide (exception ou résultat typé).
- Où le domaine reçoit le seuil et les jours off (réglages utilisateur, `DEFAULT_USER_SETTINGS`, constantes des niveaux à centraliser plutôt que littéraux).
- Les points par type (`loadPoints`) ne sont utilisés que pour le pré-remplissage ; vérifier s'il faut un utilitaire de pré-remplissage ici ou dans une tâche formulaire.
- Les points d'un élément perso sont-ils lus tels quels depuis la base ou recalculés ? (La spec impose « tels quels ».)
