# backend-nodejs (NestJS). Built by the root docker-compose.yml.
#   target "dev"  : all dependencies, source mounted by docker-compose.dev.yml, `nest start --watch`
#   target "prod" : compiled dist/ + production dependencies only (default)
FROM node:26-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS deps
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

FROM node:26-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS prod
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
