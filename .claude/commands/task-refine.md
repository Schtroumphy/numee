---
description: Étapes 2-3 - PO (critères Given/When/Then, défauts documentés) en parallèle de l'Archi (brief), spec auto-validée.
argument-hint: "<id-beads>"
---

Étapes 2 et 3 pour la tâche `$ARGUMENTS`. **Autonome** : aucune annotation Plannotator, sauf `--revue`.

1. Lance **en parallèle** (deux appels Agent dans le même message) :
   - sous-agent `po` : rédige `docs/specs/$ARGUMENTS.md` avec critères Given/When/Then. Il **ne pose pas de questions** : chaque ambiguïté est tranchée avec le PRD, les maquettes ou le défaut le plus raisonnable, consignée dans « Décisions prises par défaut ». Question à Prysca seulement selon le critère strict de `/task`.
   - sous-agent `architect` : brief de contexte `docs/specs/$ARGUMENTS-brief.md`. « Aucun existant » si la tâche est neuve.
2. Auto-validation : chaque critère est-il testable, sans choix technique, périmètre ≤ ~8 critères (sinon découpe en sous-tâches `--parent`) ? Corrige une fois (relance `po` si besoin).
3. Décisions par défaut non évidentes : `bd update $ARGUMENTS --add-label a-confirmer` et note-les sur la tâche.
4. Commit `📝 docs(docs): spécifier <titre>` (skill `gitmoji`), puis `bd update $ARGUMENTS --append-notes "Étape: 3 spec auto-validée"`.
5. Enchaîne directement sur `/task-plan $ARGUMENTS`.
