# Kinnred admin dashboard — static Vite build served by Caddy (D-077).
# A Dockerfile rather than Railway's auto-builder: deterministic, and the
# auto-builder's node_modules cache mount breaks `npm ci` (EBUSY).

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Baked into the bundle at build time. Railway passes service variables to
# the build when they are declared as ARG.
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
RUN test -n "$VITE_API_URL" || (echo "VITE_API_URL must be set for the admin build" && exit 1)
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
