# ---- Stage 1: build the Angular frontend ----
FROM node:22-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json frontend/ng-openapi-gen.json ./
# Contract for ng-openapi-gen (runs as postinstall of npm ci above).
COPY backend/openapi.yaml /app/backend/openapi.yaml
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: backend ----
FROM node:22-bookworm-slim AS backend
WORKDIR /app/backend
COPY backend/package*.json ./
# Contracts for openapi-typescript (both generated as postinstall of npm ci).
COPY backend/openapi.yaml ./openapi.yaml
COPY backend/openapi.test.yaml ./openapi.test.yaml
RUN npm ci
COPY backend/ ./
RUN npm run build
# Runtime only needs production deps; drop devDependencies before copying.
RUN npm prune --omit=dev

# ---- Stage 3: runtime ----
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=backend /app/backend/dist ./backend/dist
COPY --from=backend /app/backend/node_modules ./backend/node_modules
COPY --from=backend /app/backend/package.json ./backend/package.json
COPY --from=frontend /app/frontend/dist/browser ./static
RUN mkdir -p /data
EXPOSE 8080
CMD ["node", "backend/dist/index.js"]
