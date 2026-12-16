# Non vérifié tant que rgv.8 (web) n'est pas livré : le script `build` de @numee/web n'existe pas encore.
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY apps/web apps/web
COPY packages packages
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @numee/web build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
# envsubst (entrypoint nginx) génère conf.d/default.conf depuis le gabarit.
ENV WEB_CONTAINER_PORT=8080 API_PORT=3000
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
