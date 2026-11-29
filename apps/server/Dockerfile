# Multi-stage Dockerfile for @vibetogether/server
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.23.0 --activate

FROM base AS builder
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/database/package.json ./packages/database/
COPY apps/server/package.json ./apps/server/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source files
COPY packages/shared ./packages/shared
COPY packages/database ./packages/database
COPY apps/server ./apps/server

# Build database client and packages
RUN pnpm --filter @vibetogether/database generate
RUN pnpm --filter @vibetogether/shared build || pnpm --filter @vibetogether/shared typecheck
RUN pnpm --filter @vibetogether/server build

FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache curl

ENV NODE_ENV=production
ENV PORT=4000

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 vtserver

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/package.json ./apps/server/

USER vtserver
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:4000/api/health/ready || exit 1

CMD ["node", "apps/server/dist/index.js"]
