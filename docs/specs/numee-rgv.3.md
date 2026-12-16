# numee-rgv.3 · Docker Compose, Postgres 16, variables d'environnement et scripts

Statut : auto-validée (mode autonome). Référence PRD : §9 (Environnement local et déploiement), §7 (Fiabilité), §8.2 (arborescence).

## Contexte et user story

Tâche d'outillage (pas d'écran). Elle permet de lancer Numee en local avec une base PostgreSQL 16 persistante.

> En tant que développeuse de Numee, je veux démarrer la base (ou toute l'application) en une commande, avec une configuration par variables d'environnement, afin de développer avec hot reload et de déployer en local de façon reproductible.

## Périmètre

- Une définition Docker Compose complète : `db` (Postgres 16, données persistantes), `api`, `web`, et un volume `uploads` pour les fichiers.
- Une surcharge de développement qui ne lance que `db`, pour travailler avec `pnpm dev`.
- Un fichier `.env.example` versionné listant toutes les variables ; `.env` non versionné.
- Scripts : `pnpm dev`, `pnpm deploy:local`, `pnpm db:backup`, `pnpm db:restore` (squelette), `pnpm docs:serve` (port 4000, dossier `docs/`).
- Équivalents Makefile (alias fins vers les scripts pnpm).

## Hors périmètre

- Code de l'API et du web (tâches suivantes) : les services `api` et `web` sont déclarés, mais leur image réelle dépend de ces tâches.
- Migrations, seed, `GET /health` : `deploy:local` appelle ce qui existe et signale clairement ce qui manque (voir CA6).
- Sauvegarde/restauration complètes (numee-c9g.2) : ici, squelette uniquement.
- Aucun `git push`.

## Critères d'acceptation

- **CA1** · Given un dépôt fraîchement cloné et Docker disponible, When je copie `.env.example` en `.env` puis lance `pnpm dev`, Then un Postgres 16 démarre seul (sans `api` ni `web` conteneurisés), devient « healthy » et accepte une connexion avec les identifiants du `.env`.
- **CA2** · Given la base démarrée et des données écrites, When j'arrête puis relance les conteneurs (sans supprimer les volumes), Then les données sont toujours présentes.
- **CA3** · Given `.env.example`, When je le lis, Then chaque variable utilisée par la configuration Compose et les scripts y figure avec une valeur d'exemple non secrète et un commentaire en français ; `.env` est ignoré par git et `.env.example` est versionné.
- **CA4** · Given la configuration Compose complète, When je la valide (`docker compose config`), Then elle est valide et déclare `db`, `api`, `web`, un volume persistant pour la base et un volume `uploads` monté sur l'`api`.
- **CA5** · Given `.env` absent, When je lance une commande qui en dépend, Then elle échoue avec un message en français indiquant de copier `.env.example` en `.env`.
- **CA6** · Given `pnpm deploy:local`, When je l'exécute, Then il enchaîne build, `docker compose up -d`, migrations puis vérification de santé ; si une étape n'est pas encore disponible (migrations, `/health`), elle est signalée « non disponible » sans casser silencieusement, et un échec réel retourne un code de sortie non nul.
- **CA7** · Given `pnpm docs:serve`, When je l'exécute, Then le contenu de `docs/` est servi en HTTP sur `http://localhost:4000`.
- **CA8** · Given `pnpm db:backup` et `pnpm db:restore`, When je les exécute, Then ils existent et affichent un message en français indiquant qu'ils sont un squelette (implémentation : numee-c9g.2), avec code de sortie non nul pour `restore` si aucun fichier n'est fourni.

## Cas limites et messages (français)

- `.env` manquant : « Fichier .env introuvable. Copiez .env.example en .env puis relancez. »
- Docker non lancé : message explicite « Docker n'est pas démarré. »
- Port Postgres déjà occupé : le port hôte est configurable via `.env` (variable dédiée).
- `db:restore` sans argument : « Indiquez le fichier de sauvegarde à restaurer. »
- Étape non disponible dans `deploy:local` : « Étape ignorée : migrations non disponibles. » (idem pour la santé).

## Décisions prises par défaut (2026-12-16)

- Le Makefile est un simple alias vers les scripts pnpm (le PRD autorise l'un ou l'autre) : une seule source de vérité.
- Port Postgres hôte par défaut : 5432, configurable ; port `docs:serve` : 4000 (imposé par la tâche).
- Valeurs de `.env.example` : identifiants de développement fictifs, jamais de secret réel.
- `deploy:local` tolère l'absence de migrations et de `/health` tant que les tâches correspondantes ne sont pas livrées (CA6).
- `db:backup` / `db:restore` : squelette, comportement réel renvoyé à numee-c9g.2.
- `docs:serve` n'exige pas Docker.

## Questions pour l'archi

- Choix de l'image/serveur pour les services `api` et `web` (Dockerfiles, build multi-étapes), du serveur statique de `docs:serve`, et du nom du volume de données.
- Healthcheck de `db` et ordre de démarrage.
- Où vivent les fichiers Docker (`docker/` selon PRD §8.2) et le Makefile.

## Questions ouvertes

Aucune.
