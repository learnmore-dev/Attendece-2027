#!/bin/bash
# If docker build fails: patch running admin nginx to proxy /api and rewrite :8000→:18000 in JS.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! docker compose -f docker-compose.aws.yml ps admin | grep -q Up; then
  echo "Admin container not running. Start stack first."
  exit 1
fi

docker compose -f docker-compose.aws.yml cp docker/nginx-admin.conf admin:/etc/nginx/conf.d/default.conf
docker compose -f docker-compose.aws.yml exec admin nginx -t
docker compose -f docker-compose.aws.yml exec admin nginx -s reload

echo "Patched nginx in running admin container. Hard-refresh browser (Incognito)."
curl -sI "http://127.0.0.1:${ADMIN_HOST_PORT:-18080}/api/health/" | head -3 || true