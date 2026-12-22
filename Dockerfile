# ────────────── Stage 1: install dependencies ──────────────
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ────────────── Stage 2: runtime ──────────────
FROM node:22-slim
WORKDIR /app

# Release version, passed by the platform CI (see ci-workflows: APP_VERSION contract)
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION \
    NODE_ENV=production \
    PORT=8000

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# The image's built-in unprivileged user, node. Numeric, because Kubernetes cannot verify that a named user is not root.
USER 1000

EXPOSE 8000
# node directly, not npm start: npm does not forward SIGTERM, which slows pod shutdown
CMD ["node", "index.js"]
