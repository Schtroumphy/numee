---
description: Étape 7 - revue de code guidée par Prysca dans Plannotator ; l'architecte traite chaque commentaire jusqu'à validation.
argument-hint: '<id-beads>'
---

Étape 7 pour `$ARGUMENTS`. Prérequis : tests verts.

1. Ouvre la revue guidée : `/plannotator-review` (bouton Guide) sur le diff de la branche contre `develop`. **Arrête-toi** jusqu'au retour de Prysca.
2. Commentaires → sous-agent `architect` (phase D) corrige, un commit par correction ; `tester` relance les tests concernés ; rouvre la revue.
3. Recommence jusqu'à validation explicite. **Une revue non validée bloque le merge.**
4. `bd update $ARGUMENTS --append-notes "Étape: 7 revue validée"`.
5. Prochaine commande : `/task-wrap $ARGUMENTS`.
