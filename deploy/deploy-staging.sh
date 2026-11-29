#!/usr/bin/env bash
set -euo pipefail

echo "=========================================================="
echo "🚀 VIBETOGETHER — CONTROLLED STAGING DEPLOYMENT SCRIPT"
echo "=========================================================="

# Check for environment file
if [ ! -f .env.staging ]; then
  echo "❌ Error: .env.staging file not found. Copy .env.staging.example and configure credentials."
  exit 1
fi

echo "1. Exporting staging configuration..."
export $(grep -v '^#' .env.staging | xargs)

echo "2. Building and starting PostgreSQL and Redis services..."
docker compose -f docker-compose.staging.yml up -d postgres redis

echo "3. Waiting for PostgreSQL to be healthy..."
docker compose -f docker-compose.staging.yml exec -T postgres sh -c 'until pg_isready -U vibetogether; do sleep 1; done'

echo "4. Executing Prisma database migrations..."
pnpm --filter @vibetogether/database prisma migrate deploy

echo "5. Building and deploying Backend API, Next.js Web, and Caddy reverse proxy..."
docker compose -f docker-compose.staging.yml up -d --build server web caddy

echo "6. Performing readiness probe verification..."
sleep 5
HEALTH_URL="http://localhost:4000/api/health/ready"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$HEALTH_URL" || echo "000")

if [ "$STATUS" -eq 200 ]; then
  echo "✅ Staging deployment healthy! Status: 200 OK"
  curl -s "$HEALTH_URL" | jq . || cat
else
  echo "⚠️ Warning: Readiness probe returned status $STATUS. Inspecting container logs..."
  docker compose -f docker-compose.staging.yml logs --tail=50 server
fi

echo "=========================================================="
echo "Staging Deployment Completed."
echo "=========================================================="
