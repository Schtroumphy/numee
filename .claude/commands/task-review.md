---
description: Étape 7 - auto-revue de code (/code-review) ; l'architecte corrige jusqu'à validation. Revue Plannotator seulement sur demande.
argument-hint: "<id-beads>"
---

Étape 7 pour `$ARGUMENTS`. Prérequis : tests verts. **Autonome** : Prysca n'est pas sollicitée (sauf `--revue` → `/plannotator-review` guidée).

1. Lance le skill `code-review` (niveau `high`) sur le diff de la branche contre `develop`. Vérifie aussi les règles dures de `CLAUDE.md` : logique métier hors `packages/domain`, `user_id` / isolation, couleurs en dur, a11y, test désactivé, `--no-verify`.
2. Chaque constat confirmé → sous-agent `architect` (phase D) corrige, un commit par correction ; `tester` relance les tests concernés.
3. Relance la revue. **2 passes de correction max** ; validée quand il ne reste aucun constat bloquant (bug, règle dure violée, test rouge). Les nits restants sont notés sur la tâche.
4. Non validée après 2 passes → tâche `blocked` avec les constats en note, pas de merge, on passe à la suivante.
5. `bd update $ARGUMENTS --append-notes "Étape: 7 auto-revue validée"`, puis enchaîne sur `/task-wrap $ARGUMENTS`.
