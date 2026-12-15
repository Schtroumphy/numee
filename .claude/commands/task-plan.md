---
description: Étape 4 - l'architecte écrit le plan technique en plan mode (+ ADR si décision structurante), revu par Prysca dans Plannotator.
argument-hint: '<id-beads>'
---

Étape 4 pour `$ARGUMENTS`. Prérequis : spec validée (`docs/specs/$ARGUMENTS.md`).

1. Lance le sous-agent `architect` (phase B) : plan technique à partir de la spec, du brief et du PRD §5 / §8. ADR dans `docs/adr/` pour toute décision structurante ou déviation de stack.
2. Présente le plan via plan mode (EnterPlanMode / ExitPlanMode) : le hook Plannotator l'ouvre pour 🖍️ annotation. **Arrête-toi** jusqu'à validation.
3. Intègre les annotations, recommence jusqu'à validation.
4. Commit des ADR (`🏗️ archi(...)` ou `📝 docs(...)`), puis `bd update $ARGUMENTS --append-notes "Étape: 4 plan validé"`.
5. Prochaine commande : `/task-build $ARGUMENTS`.
