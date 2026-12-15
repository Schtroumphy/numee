---
description: Étapes 2-3 - PO (questions métier, critères Given/When/Then) en parallèle de l'Archi (brief de contexte), puis annotation de la spec par Prysca dans Plannotator.
argument-hint: '<id-beads>'
---

Étapes 2 et 3 pour la tâche `$ARGUMENTS`.

1. Lance **en parallèle** (deux appels Agent dans le même message) :
   - sous-agent `po` : questions métier à Prysca (une à la fois, avec défaut), rédige `docs/specs/$ARGUMENTS.md` avec critères Given/When/Then.
   - sous-agent `architect` : brief de contexte `docs/specs/$ARGUMENTS-brief.md` (fichiers, flux, ADR liés, doc vivante). « Aucun existant » si la tâche est neuve.
     Les questions du PO passent par toi : relaie-les à Prysca, ne les devine pas.
2. 🖍️ Ouvre la spec (et le brief s'il est non vide) : `/plannotator-annotate docs/specs/$ARGUMENTS.md`. **Arrête-toi** jusqu'à réponse de Prysca.
3. Annotations reçues → relance `po` pour les intégrer, recommence jusqu'à validation explicite.
4. Commit `📝 docs(docs): spécifier <titre>` (skill `gitmoji`), puis `bd update $ARGUMENTS --append-notes "Étape: 3 spec validée"`.
5. Prochaine commande : `/task-plan $ARGUMENTS`.
