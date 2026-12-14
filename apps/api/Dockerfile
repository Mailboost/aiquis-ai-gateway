FROM node:24-bookworm-slim AS base
WORKDIR /srv/gateway
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY packages/db packages/db
RUN npm run db:generate
COPY apps apps
RUN npm run build

FROM build AS migrate
USER node
CMD ["npm", "run", "db:deploy"]

FROM build AS dependencies
RUN npm prune --omit=dev --ignore-scripts

FROM base AS runtime
ENV NODE_ENV=production PORT=3200
COPY --from=dependencies /srv/gateway/node_modules ./node_modules
COPY --from=build /srv/gateway/apps/api/dist ./apps/api/dist
COPY --from=build /srv/gateway/apps/web/dist ./apps/web/dist
COPY package.json ./
USER node
EXPOSE 3200
CMD ["node", "apps/api/dist/index.js"]
