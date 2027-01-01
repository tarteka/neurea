# Dos imágenes: "app" (backend) y "web" (Caddy con el frontend compilado).
FROM node:26-bookworm-slim AS base
WORKDIR /app
RUN npm install --global pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY backend backend
COPY frontend frontend
RUN pnpm build

FROM base AS production-deps
RUN pnpm install --frozen-lockfile --prod --filter backend

FROM node:26-bookworm-slim AS app
# Para quitar los metadatos del audio y el vídeo que se suben.
RUN apt-get update \
  && apt-get install --yes --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=production-deps /app /app
COPY --from=build /app/backend/dist dist
COPY backend/drizzle drizzle
USER node
CMD ["node", "dist/main.js"]

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/frontend/dist /srv
