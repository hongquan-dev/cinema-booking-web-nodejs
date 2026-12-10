# backend-nodejs (NestJS). Built by the root docker-compose.yml.
#   target "dev"  : all dependencies, source mounted by docker-compose.dev.yml, `nest start --watch`
#   target "prod" : compiled dist/ + production dependencies only (default)
FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

FROM deps AS dev
COPY . .
RUN mkdir -p /secrets && chown node:node /secrets
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["npm", "run", "start:dev"]

FROM deps AS build
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS prod
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json docker-entrypoint.sh ./
RUN mkdir -p /secrets && chown node:node /secrets
USER node
EXPOSE 8082
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
