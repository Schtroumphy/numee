---
name: gitmoji
description: Format des messages de commit de Numee (gitmoji + type + scope, en français, avec Refs beads). À utiliser à chaque commit, sans exception.
---

# Skill gitmoji

À utiliser **à chaque commit**.

## Format

```
<emoji> <type>(<scope>): <description à l'impératif, en français>

<corps optionnel : le pourquoi>

Refs: <id beads>
```

Si le contexte de session impose une ligne d'attribution (`Co-Authored-By: …`), elle vient **après** `Refs:`.

## Correspondances

| Emoji | Type     | Usage                                       |
| ----- | -------- | ------------------------------------------- |
| 🎉    | init     | Initialisation du projet                    |
| ✨    | feat     | Nouvelle fonctionnalité                     |
| 🐛    | fix      | Correction de bug                           |
| ♻️    | refactor | Refactorisation                             |
| 💄    | ui       | Style, UI                                   |
| ✅    | test     | Ajout ou mise à jour de tests               |
| 📝    | docs     | Documentation (dont doc vivante)            |
| 🗃️    | db       | Schéma, migrations                          |
| 🔧    | config   | Configuration                               |
| 🐳    | docker   | Docker                                      |
| 🚀    | deploy   | Déploiement                                 |
| 🔒    | security | Sécurité                                    |
| 🏗️    | archi    | Changement d'architecture                   |
| ⬆️    | deps     | Mise à jour de dépendances                  |
| 🔥    | remove   | Suppression de code ou de fichiers          |
| 🚧    | wip      | Travail en cours (**jamais sur `develop`**) |

## Règles

1. Un commit = un changement logique.
2. Première ligne : 72 caractères maximum.
3. `scope` = paquet ou écran : `web`, `api`, `domain`, `db`, `shared`, `mois`, `semaine`, `annee`, `aujourdhui`, `suivi`, `docs`…
4. Description à l'impératif, en français, sans point final.
5. Toujours le trailer `Refs: <id beads>` (ex. `Refs: numee-ab12`). Hors tâche (init, config globale) : `Refs: none`.
6. commitlint vérifie le format dans le hook `commit-msg` (mis en place par la tâche Socle).
7. Jamais de `--no-verify`.

## Exemples

```
✨ feat(domain): calculer le score de charge d'une semaine

La capacité tient compte des jours off.

Refs: numee-ab12
```

```
🗃️ db(db): ajouter la table life_domains avec user_id indexé

Refs: numee-cd34
```
