---
description: Étape 9 - ferme la tâche beads et donne à Prysca un résumé court.
argument-hint: "<id-beads>"
---

Étape 9 pour `$ARGUMENTS`.

1. Vérifie : branche mergée dans `develop`, worktree supprimé, doc commitée, tests verts.
2. `bd close $ARGUMENTS --reason "<résumé en une ligne>"`.
3. Crée les tâches de suivi découvertes (`bd create … --deps discovered-from:$ARGUMENTS`) et les faits durables (`bd remember "…"`).
4. `bd ready` : liste ce qui est débloqué.
5. Résumé pour Prysca (5 lignes max) : ce qui est livré, tests, lien doc vivante, ce qui est débloqué, prochaine commande suggérée (`/task`).
