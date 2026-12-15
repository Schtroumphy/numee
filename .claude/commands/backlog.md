---
description: Affiche l'état du backlog Numee (epics, prêt, en cours, bloqué) et suggère la prochaine tâche.
---

Exécute `bd ready`, `bd list --status in_progress`, `bd blocked`, puis `bd list --type epic`. Présente un tableau court par epic (avancement fermé/total), les tâches prêtes (et lesquelles peuvent tourner en parallèle selon §10.5), et recommande la prochaine commande `/task <id>`.
