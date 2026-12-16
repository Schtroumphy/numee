---
name: gitflow
description: Branches, worktrees, rebase et merge de Numee (une tâche beads = une branche feature). À utiliser pour créer une branche, travailler en parallèle, merger ou publier une version.
---

# Skill gitflow

## Branches

- `main` : versions livrées, taguées (`v0.1.0`…)
- `develop` : intégration
- `feature/<id-beads>-<slug>` : **une branche par tâche**, depuis `develop`
- `release/<version>` : préparation de version, depuis `develop`
- `hotfix/<version>` : correctif urgent, depuis `main`

## Règles

1. Avant de coder : `git switch develop && git pull` (seulement si un remote existe), puis `git switch -c feature/<id>-<slug>`.
2. Quand deux tâches avancent en parallèle, chacune a son **worktree** :
   `git worktree add ../numee-<id> -b feature/<id>-<slug> develop`
   Ne jamais mélanger deux branches dans le même dossier.
3. Commits avec le skill `gitmoji`.
4. Avant le merge : `git merge develop` dans la feature (pas de rebase une fois la branche poussée), tests verts (unitaires, intégration, E2E concernés), auto-revue validée.
5. Merge dans `develop` en `--no-ff`, **une branche à la fois**, puis suppression de la branche et du worktree :
   ```bash
   git switch develop
   git merge --no-ff feature/<id>-<slug> -m "🔀 merge(<scope>): <titre de la tâche>

   Refs: <id>"
   git branch -d feature/<id>-<slug>
   git worktree remove ../numee-<id>   # si worktree
   ```
6. Release : `release/x.y.z` → merge dans `main` et `develop`, tag `vx.y.z`.
7. **Jamais** de commit direct sur `main` ni `develop` (exception : le commit `🎉 init` initial et la création de `develop`).
8. Push autorisé pour les branches `feature/*` et `bd dolt push` uniquement. **Jamais** de push de `main`/`develop`, jamais `--force`.

## Slug

Minuscules, tirets, sans accents, 5 mots max : `feature/numee-ab12-score-de-charge`.

## Parallélisme

- 2 tâches maximum de front, uniquement si `bd ready` les donne sans dépendance entre elles.
- Une tâche qui touche le schéma de base (label `db`) n'avance jamais en parallèle d'une autre tâche `db`.
- Le merge reste séquentiel : la seconde tâche met à jour sa feature avec `develop` avant son propre merge.
