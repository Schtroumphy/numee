---
name: living-doc
description: Produit la documentation vivante d'un incrément Numee (mini présentation HTML autonome de 10 slides, schémas Mermaid) et met à jour les index. À utiliser après la revue de code d'une tâche.
---

# Skill living-doc

Chaque tâche livrée ajoute une **mini présentation locale**, lisible en 2 à 3 minutes.

## Emplacement

`docs/increments/<id-beads>-<slug>/index.html` : un fichier HTML **autonome** (pas de build), slides navigables au clavier (← → , Espace, Début/Fin). Mermaid chargé via `<script type="module">` depuis `https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs`.

Point de départ : copier `docs/increments/_template/index.html` et remplacer les `{{…}}`.

## Les 10 slides (une par point)

1. **Titre** : tâche beads, date, branche, lien vers `docs/specs/<id>.md`.
2. **Le besoin** : user story et critères d'acceptation, une phrase chacun.
3. **Ce qui a changé** : capture ou description de l'écran, avant / après.
4. **Schéma d'architecture** : composants touchés et leurs appels (front, API, domaine, base) — Mermaid `flowchart`.
5. **Flux** : parcours principal — Mermaid `sequenceDiagram`.
6. **Données** : extrait du schéma modifié — Mermaid `erDiagram` (« Aucun changement de schéma » sinon).
7. **⚠️ Points critiques** : règles métier sensibles, cas limites, risques, dette laissée volontairement.
8. **Tests** : couverture unitaire / intégration / E2E et résultat réel (nombres issus de l'exécution).
9. **Décisions** : ADR créés ou impactés (liens vers `docs/adr/`).
10. **Et ensuite** : tâches beads débloquées (`bd show <id>` → dépendants).

## Sources à lire avant d'écrire

`bd show <id>`, `docs/specs/<id>.md`, `git log develop..<branche>`, `git diff develop...<branche> --stat`, rapport du testeur dans les notes beads, ADR touchés. **Ne rien inventer** : si une info manque, l'écrire explicitement.

## Vues d'ensemble à mettre à jour

- `docs/increments/index.html` : ajouter l'incrément en tête (plus récent d'abord), avec son epic.
- `docs/architecture/index.html` : modifier le schéma global **uniquement** si l'incrément change l'architecture.
- `pnpm docs:serve` sert `docs/` sur `http://localhost:4000`.

## Commit

`📝 docs(docs): documenter l'incrément <slug>` + `Refs: <id>`. Ajouter le lien de la doc à la tâche : `bd update <id> --append-notes "Doc vivante : docs/increments/<id>-<slug>/"`.

## Annotation

Prysca peut annoter la présentation : `/plannotator-annotate docs/increments/<id>-<slug>/index.html --render-html`.
