# ADR 0001 — Format de commit gitmoji vérifié par commitlint

- **Statut** : proposé
- **Date** : 2026-12-15
- **Tâche** : numee-rgv.2

## Contexte

Le PRD §8.1 impose commitlint (gitmoji) et le skill `gitmoji` définit le format `<emoji> <type>(<scope>): <description>` + trailer `Refs:`. Le preset `config-conventional` et son parseur ne gèrent pas un emoji en préfixe de l'en-tête. Quatre emoji (♻️ 🗃️ 🏗️ ⬆️) existent avec ou sans sélecteur de variation U+FE0F selon le clavier ou l'outil : une regex naïve rejetterait des messages valides ou en accepterait de faux.

## Décision

- Pas de preset conventional. Un **plugin local** commitlint (`tools/commitlint/gitmoji-plugin.mjs`) expose des règles qui lisent le message brut (`commit.raw`, lignes `#` retirées) et ne dépendent pas du parseur.
- Une règle par exigence, chacune avec un message d'erreur en français : emoji présent, type connu, emoji cohérent avec le type, scope obligatoire (kebab-case libre : `[a-z0-9-]+`), description non vide, pas de point final, en-tête de 72 caractères maximum, trailer `Refs:` présent et valide (`Refs: none` ou id beads `numee-<alnum>` avec sous-tâches `.N`), `Co-Authored-By:` uniquement après `Refs:`.
- **Emoji** : la table de référence est dans le plugin et les comparaisons se font après suppression de U+FE0F des deux côtés, donc les deux formes sont acceptées. Longueur de l'en-tête : points de code après suppression de U+FE0F (un emoji compte pour 1).
- **Exemptions** : `Merge …`, `fixup! …`, `squash! …` (commits de fusion `--no-ff` du gitflow et rebase automatique). `🚧 wip` accepté sur toute branche (l'interdit sur `develop` relève du gitflow).
- **Test** : suite Vitest sur le plugin (`@commitlint/lint` + `@commitlint/load` sur la config réelle), qui passe en revue chaque paire emoji/type, avec et sans U+FE0F, et chaque cas CA8/CA9. Aucun faux commit.

## Alternatives écartées

- `headerPattern` du parseur conventional : ne couvre ni la cohérence emoji/type, ni le trailer, et les erreurs sont peu explicites.
- Liste fermée de scopes : les scopes futurs sont nombreux (écrans, `e2e`, `docker`…), décision de Prysca : scope libre mais obligatoire.
- Paquet tiers `commitlint-config-gitmoji` : format et emoji différents du skill.

## Conséquences

- Le format du skill est la source de vérité ; toute évolution du skill impose de mettre à jour la table du plugin et ses tests.
- Un peu de code maison à maintenir (petit, pur, testé).
- Les `Merge` ne sont pas contrôlés : la qualité des messages de merge repose sur le gitflow.
