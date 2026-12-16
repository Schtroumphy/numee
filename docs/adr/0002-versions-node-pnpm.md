# ADR 0002 — Versions Node et pnpm figées

- **Statut** : proposé (versions à confirmer par Prysca)
- **Date** : 2026-12-15
- **Tâche** : numee-rgv.2

## Contexte

Le monorepo doit être reproductible sur un clone neuf (CA1, CA10) et pour les agents. Environnement constaté : Node v22.22.3, pnpm 12.23.0 (installé hors du dossier du projet), Corepack 0.34.6. La version pnpm 12 est plus récente que la ligne connue lors de la rédaction du brief (10.x) : elle est retenue parce qu'elle est celle réellement installée et utilisée.

## Décision

- `packageManager: "pnpm@12.23.0"` dans le `package.json` racine (Corepack ou pnpm refuse une autre version).
- `engines` : `node >=22`, `pnpm >=12`. `.nvmrc` : `22`. `.npmrc` : `engine-strict=true`.
- Les scripts de build des dépendances (ex. `esbuild`) sont autorisés explicitement via `onlyBuiltDependencies` dans `pnpm-workspace.yaml`, au fil des tâches suivantes.
- `typescript` est fixé à `~6.0.3` (et non en caret) : `typescript-eslint` 8.x n'accepte pas TypeScript 7.0.2 (version la plus récente à l'installation). Le tilde limite les mises à jour aux correctifs 6.0.x ; passer à 7 = un commit `⬆️ deps` une fois `typescript-eslint` compatible.
- Les autres versions des dépendances de développement sont résolues à l'installation (caret) et figées par `pnpm-lock.yaml`, committé.

## Alternatives écartées

- Rétrograder vers pnpm 10 : obligerait chaque poste et agent à une version différente de celle installée.
- Ne pas figer : build non reproductible.
- TypeScript 7.0.2 : refusé par `typescript-eslint` (plage de versions non supportée), donc lint typé impossible.

## Conséquences

- Un poste avec un autre pnpm échoue avec un message clair : voulu.
- Changer de version = un commit `⬆️ deps` qui met à jour `packageManager` et le lockfile.
