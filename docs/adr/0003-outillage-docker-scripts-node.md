# ADR 0003 — Outillage Docker et scripts Node sans dépendance

- **Statut** : proposé
- **Date** : 2026-12-16
- **Tâche** : numee-rgv.3

## Contexte

Il faut lancer la base (Postgres 16), l'API et le web en local avec Docker Compose, et exposer `pnpm dev`, `deploy:local`, `db:backup`, `db:restore`, `docs:serve` (PRD §8.2, §9). L'API et le web n'existent pas encore (rgv.5, rgv.8).

## Décision

1. Scripts d'orchestration en Node sans dépendance (`tools/*.mjs`, `node:child_process`, `node:http`) plutôt qu'en shell ou en paquet npm : messages français centralisés, portable, testable avec Vitest. Le Makefile n'est qu'un alias.
2. `docs:serve` utilise `node:http` : aucun paquet de serveur statique.
3. Dockerfiles multi-étapes rédigés mais non vérifiables tant que rgv.5 et rgv.8 ne fournissent pas de script `build`. Seuls `docker compose config` et le démarrage de `db` sont validés ici. Web de prod : nginx avec proxy `/api` ; `docker/nginx.conf.template` est rendu par envsubst (`WEB_CONTAINER_PORT`, `API_PORT`).
4. Override de dev par profils : `api` et `web` portent le profil `app` dans `docker-compose.override.yml`. `docker compose up` en dev ne lance que `db`. `deploy:local` utilise `-f docker-compose.yml` (sans override) : tout démarre, la base n'est pas publiée, donc les migrations s'exécutent dans la stack (`docker compose run --rm api pnpm db:migrate`).

## Conséquences

- Aucune déviation de la stack (Docker, Compose, Postgres 16 prévus par le PRD).
- `deploy:local` échoue explicitement au build tant que rgv.5 et rgv.8 ne sont pas livrés ; l'échec n'est jamais masqué.
- Les étapes migrations et santé sont ignorées (message) tant que rgv.4 et rgv.5 ne sont pas livrés.
