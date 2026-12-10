# syntax=docker/dockerfile:1
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
# Build analyses the app by running it: a dummy URL satisfies env validation (no connection is made).
RUN DATABASE_URL=postgres://build:build@localhost:5432/build \
    AUTH_ENCRYPTION_KEY="$(head -c 32 /dev/zero | base64)" \
    pnpm build

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --prod --ignore-scripts

FROM node:24-slim AS runtime
LABEL org.opencontainers.image.source="https://github.com/co-lcs/koin"
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/drizzle ./drizzle
COPY scripts ./scripts
COPY package.json ./
USER node
EXPOSE 3000
CMD ["node", "build"]
