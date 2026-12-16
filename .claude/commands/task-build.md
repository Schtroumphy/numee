---
description: Étapes 5-6 - implémentation (architecte) en parallèle de l'écriture des tests (testeur), puis exécution des tests et boucle jusqu'au vert.
argument-hint: "<id-beads>"
---

Étapes 5 et 6 pour `$ARGUMENTS`. Prérequis : plan validé. Travaille dans la branche / le worktree de la tâche.

1. Lance **en parallèle** (même message) :
   - sous-agent `architect` (phase C) : implémente le plan en petits commits gitmoji.
   - sous-agent `tester` : écrit les tests rouges depuis les critères de `docs/specs/$ARGUMENTS.md` (unitaire, intégration dont isolation `user_id`, E2E).
2. Quand les deux ont fini : sous-agent `tester` exécute lint, typecheck, `pnpm test`, `pnpm test:int`, `pnpm test:e2e` (concernés).
3. Échec → rapport précis renvoyé à `architect`, correction, ré-exécution. **3 boucles max**, puis tâche `blocked` (rapport en note) et on passe à la suivante. Jamais de test désactivé.
4. Vert : `bd update $ARGUMENTS --append-notes "Étape: 6 tests verts · <chiffres réels>"`.
5. Enchaîne directement sur `/task-review $ARGUMENTS`.
