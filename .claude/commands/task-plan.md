---
description: Étape 4 - l'architecte écrit le plan technique (+ ADR si décision structurante), auto-validé.
argument-hint: "<id-beads>"
---

Étape 4 pour `$ARGUMENTS`. Prérequis : spec prête (`docs/specs/$ARGUMENTS.md`). **Autonome** : pas de plan mode ni de revue Plannotator, sauf `--revue`.

1. Lance le sous-agent `architect` (phase B) : plan technique à partir de la spec, du brief et du PRD §5 / §8, écrit dans `docs/specs/$ARGUMENTS-plan.md`. ADR dans `docs/adr/` pour toute décision structurante ou déviation de stack.
2. Auto-validation : le plan couvre-t-il chaque critère CA ? Règles métier dans `packages/domain` ? `user_id` et test d'isolation prévus ? Tokens de design, a11y ? Corrige une fois si un point manque.
3. Commit du plan et des ADR (`🏗️ archi(...)` ou `📝 docs(...)`), puis `bd update $ARGUMENTS --append-notes "Étape: 4 plan auto-validé"`.
4. Enchaîne directement sur `/task-build $ARGUMENTS`.
