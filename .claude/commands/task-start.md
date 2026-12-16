---
description: Étape 1 - prend une tâche beads (claim), crée la branche feature et, si besoin, le worktree.
argument-hint: "[id-beads]"
---

Étape 1 du process Numee. Applique les skills `gitflow` et `gitmoji`.

1. Si `$ARGUMENTS` est vide : `bd ready`, propose la tâche la plus prioritaire (et une 2e indépendante si le parallélisme est possible), et enchaîne sans demander confirmation. Sinon `bd show $ARGUMENTS`.
2. Refuse si la tâche est un epic, est bloquée, ou touche le schéma (label `db`) alors qu'une autre tâche `db` est en cours (`bd list --status in_progress`).
3. `bd update <id> --claim`.
4. Crée la branche depuis `develop` : `feature/<id>-<slug>` (ou un worktree `../numee-<id>` si une autre tâche est en cours). Vérifie que `develop` existe ; sinon dis-le.
5. Publie la branche : `git push -u origin feature/<id>-<slug>` (échec → note sur la tâche, continue).
6. `bd update <id> --append-notes "Étape: 1 prise · branche feature/<id>-<slug>"`.
7. Annonce en une ligne (tâche, branche) puis enchaîne directement sur `/task-refine <id>`.
