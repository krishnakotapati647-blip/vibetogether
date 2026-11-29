#!/usr/bin/env bash
set -euo pipefail

echo "=========================================================="
echo "⏪ VIBETOGETHER — STAGING ROLLBACK SCRIPT"
echo "=========================================================="

echo "1. Stopping application containers (server, web, caddy)..."
docker compose -f docker-compose.staging.yml stop server web caddy

echo "2. Reverting to previous stable image tags or commit..."
# If previous backup image exists
PREV_IMAGE="vibetogether-server:previous"
if docker image inspect "$PREV_IMAGE" > /dev/null 2>&1; then
  echo "Rolling back to $PREV_IMAGE..."
  docker tag "$PREV_IMAGE" vibetogether-server:latest
fi

echo "3. Restarting application services..."
docker compose -f docker-compose.staging.yml up -d server web caddy

echo "4. Probing health endpoint..."
sleep 5
curl -s http://localhost:4000/api/health | jq . || cat

echo "Rollback sequence completed."
