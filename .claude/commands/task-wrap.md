---
description: Étape 8 - documentaliste (doc vivante de l'incrément) en parallèle du deployer (merge dans develop et déploiement local).
argument-hint: "<id-beads>"
---

Étape 8 pour `$ARGUMENTS`. Prérequis : auto-revue validée.

1. Lance **en parallèle** :
   - sous-agent `documentalist` : doc vivante `docs/increments/$ARGUMENTS-<slug>/` (skill `living-doc`), index mis à jour, commit `📝 docs(...)`.
   - sous-agent `deployer` : met la feature à jour, merge `--no-ff` dans `develop` (local), `pnpm deploy:local`, health check.
   Le merge doit inclure la doc : le `deployer` attend le commit du `documentalist` avant de merger.
2. **Avant le merge**, pousse l'état final de la branche : `git push origin feature/<id>-<slug>` (push simple, fast-forward). Jamais de push de `develop`/`main`, jamais de `--force`. Échec → note sur la tâche, continue.
3. La branche étant publiée, **pas de rebase** (il imposerait un `--force`) : si `develop` a avancé, merge `develop` dans la feature, puis re-push.
4. Un seul merge à la fois. `develop` reste en local (non poussée).
5. `bd update $ARGUMENTS --append-notes "Étape: 8 mergé en local · doc: docs/increments/$ARGUMENTS-<slug>/"`.
6. Enchaîne directement sur `/task-close $ARGUMENTS`.
