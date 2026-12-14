# frontend-reactjs (Vite + React). Built by the root docker-compose.yml.
#   target "dev"  : Vite dev server with hot reload (source mounted by docker-compose.dev.yml)
#   target "prod" : static build served by Nginx, which also proxies /api (backend) and /media (MinIO) (default)
FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS dev
COPY . .
EXPOSE 5173
CMD ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"]

FROM deps AS build
# Public origin the browser calls the API on (Nginx below proxies /api to the backend)
ARG VITE_API_URL=http://localhost:8080
ARG VITE_ALLOW_INSECURE_API=
ENV VITE_API_URL=$VITE_API_URL VITE_ALLOW_INSECURE_API=$VITE_ALLOW_INSECURE_API
COPY . .
RUN pnpm build
# Compressed copies served by Nginx (gzip_static): best ratio, no CPU spent per request
RUN find dist/assets -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' \) -exec gzip -9 -k {} +

FROM nginx:1.30-alpine@sha256:839a46320b970364a4b36235bc6460ebd59ef390e04aee23c55ade270301fc5c AS prod
COPY nginx.docker.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
