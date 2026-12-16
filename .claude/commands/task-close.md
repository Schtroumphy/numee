---
description: Étape 9 - ferme la tâche beads et donne à Prysca un résumé court.
argument-hint: "<id-beads>"
---

Étape 9 pour `$ARGUMENTS`.

1. Vérifie : branche feature poussée et mergée dans `develop`, worktree supprimé, doc commitée, tests verts. Pas de merge dans `develop` → pas de `bd close` (tâche `blocked`).
2. `bd close $ARGUMENTS --reason "<résumé en une ligne>"`.
3. `bd dolt push` (état beads uniquement ; échec → note, continue).
4. Crée les tâches de suivi découvertes (`bd create … --deps discovered-from:$ARGUMENTS`) et les faits durables (`bd remember "…"`).
5. `bd ready` : liste ce qui est débloqué.
6. Résumé en 3 lignes (livré, tests, doc vivante). **N'attends pas de réponse** : enchaîne sur la tâche suivante de `bd ready` si on est en `/autopilot` ou `/task` sans argument.
