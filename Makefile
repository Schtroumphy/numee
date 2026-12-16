# Alias minces : toute la logique est dans les scripts pnpm.
.PHONY: env dev deploy backup restore docs ci

env:
	cp -n .env.example .env

dev:
	pnpm dev

deploy:
	pnpm deploy:local

backup:
	pnpm db:backup

restore:
	pnpm db:restore $(FILE)

docs:
	pnpm docs:serve

ci:
	pnpm ci:local
