FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM dunglas/frankenphp:1-php8.5-bookworm AS runtime
# High ports need no file capabilities; restricted hosts reject privileged executables.
RUN setcap -r /usr/local/bin/frankenphp && install-php-extensions pdo_pgsql && apt-get update && apt-get install -y --no-install-recommends libstdc++6 libatomic1 ca-certificates && rm -rf /var/lib/apt/lists/* && groupadd --gid 10001 playboard && useradd --uid 10001 --gid playboard --create-home playboard
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=build --chown=playboard:playboard /app/dist ./dist
COPY --from=build --chown=playboard:playboard /app/node_modules ./node_modules
COPY --chown=playboard:playboard apps/server/migrations ./apps/server/migrations
COPY --chown=playboard:playboard apps/catalog-api ./apps/catalog-api
COPY --chown=playboard:playboard scripts/start-production.mjs scripts/php-runtime.mjs ./scripts/
COPY apps/catalog-api/php.ini /usr/local/etc/php/conf.d/zz-playboard.ini
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000 SERVE_WEB=true
USER playboard
EXPOSE 10000
ENTRYPOINT []
CMD ["node", "scripts/start-production.mjs"]
