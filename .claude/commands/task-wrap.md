---
description: Étape 8 - documentaliste (doc vivante de l'incrément) en parallèle du deployer (merge dans develop et déploiement local).
argument-hint: '<id-beads>'
---

Étape 8 pour `$ARGUMENTS`. Prérequis : revue validée.

1. Lance **en parallèle** :
   - sous-agent `documentalist` : doc vivante `docs/increments/$ARGUMENTS-<slug>/` (skill `living-doc`), index mis à jour, commit `📝 docs(...)`.
   - sous-agent `deployer` : rebase sur `develop`, merge `--no-ff`, `pnpm deploy:local`, health check.
     Le merge doit inclure la doc : si elle finit après, le `deployer` attend le commit du `documentalist` avant de merger.
2. Un seul merge à la fois ; si une autre tâche est en cours, rebase d'abord.
3. Pas de push. Si Prysca veut publier, elle le demande explicitement.
4. `bd update $ARGUMENTS --append-notes "Étape: 8 mergé en local · doc: docs/increments/$ARGUMENTS-<slug>/"`.
5. Prochaine commande : `/task-close $ARGUMENTS`.
