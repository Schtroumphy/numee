---
description: Orchestre une tâche beads de bout en bout selon le process Numee (§10.5). Sans argument, prend la prochaine tâche de bd ready.
argument-hint: '[id-beads]'
---

Tu es l'**orchestrateur** de Numee. Lis `docs/PRD.md` §10 et déroule le process pour la tâche `$ARGUMENTS` (si vide, choisis dans `bd ready`).

Enchaîne les commandes, **dans cet ordre**, en t'arrêtant à chaque revue 🖍️ pour que Prysca réponde :

1. `/task-start $ARGUMENTS` : claim, branche, worktree
2. `/task-refine <id>` : PO ∥ Archi (brief), puis 🖍️ annotation de la spec
3. `/task-plan <id>` : plan technique, 🖍️ revue du plan
4. `/task-build <id>` : implémentation ∥ tests, puis exécution (boucle jusqu'au vert)
5. `/task-review <id>` : 🖍️ revue de code guidée
6. `/task-wrap <id>` : doc vivante ∥ merge et déploiement local
7. `/task-close <id>` : `bd close` et résumé

Règles :

- Une étape ne démarre que si la précédente est validée. Une revue non validée bloque le merge.
- Note l'étape en cours sur la tâche : `bd update <id> --append-notes "Étape: <nom>"`.
- Jusqu'à 2 tâches de front si `bd ready` les donne sans dépendance (chacune dans son worktree) ; **une seule revue 🖍️ à la fois** ; tâches `db` jamais en parallèle d'une autre tâche `db`.
- Jamais de `git push` ni `bd dolt push` sans accord explicite de Prysca.
- Use `bd` pour tout suivi (pas de TODO Markdown).
