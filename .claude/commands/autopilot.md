---
description: Enchaîne les tâches du backlog en autonomie jusqu'à 90 % de tâches fermées (ou plus aucune tâche faisable).
argument-hint: "[seuil en % — défaut 90]"
---

Objectif : fermer les tâches du backlog Numee, en autonomie, jusqu'à ce que **fermées / total ≥ seuil** (`$ARGUMENTS`, 90 % si vide), epics exclus.

Boucle :

1. `bd stats` → taux de réalisation (tâches fermées / tâches non-epic). Si ≥ seuil : stop, bilan.
2. `bd ready` → tâches faisables (priorité la plus haute d'abord, jusqu'à 2 en parallèle si indépendantes, jamais 2 `db` ensemble). Ignore les epics et les tâches `blocked` par un échec précédent.
3. Pour chaque tâche, exécute `/task <id>` en mode autonome (pas d'arrêt 🖍️, défauts documentés, 3 boucles de correction max).
4. Reviens à 1. Ne t'arrête pas entre deux tâches, ne demande pas confirmation.

Arrêt anticipé (seulement) : plus aucune tâche faisable dans `bd ready`, ou question métier réellement bloquante sans défaut possible.

Si le contexte devient long, continue : l'état est dans beads (`bd ready`, notes d'étape), tu peux reprendre là où tu en étais.

## Bilan final (10 lignes max)

- Taux de réalisation atteint (X / Y, %).
- Tâches livrées (ids + une ligne).
- Tâches bloquées et pourquoi (`bd list --status blocked`).
- **À confirmer par Prysca** : décisions par défaut (`bd list --label a-confirmer`), avec le choix retenu.
- Rappel : branches feature et beads poussées ; `develop` mergée en local seulement (à pousser ou à passer en PR par Prysca).
