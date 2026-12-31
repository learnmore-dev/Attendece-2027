#!/bin/bash
# Fix admin UI calling wrong API port (8000 → 18000). Rebuilds admin with VITE_API_URL from .env.
# Run on EC2: bash scripts/fix-admin-api-url-aws.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f docker-compose.aws.yml ]; then
  echo "Run from attendence repo root (missing docker-compose.aws.yml)."
  exit 1
fi

API_PORT="${API_HOST_PORT:-18000}"
ADMIN_PORT="${ADMIN_HOST_PORT:-18080}"

PUBLIC_IP=""
if command -v curl >/dev/null 2>&1; then
  PUBLIC_IP="$(curl -sf http://169.254.169.254/latest/meta-data/public-ipv4 || true)"
fi
PUBLIC_IP="${PUBLIC_IP:-3.110.237.56}"

if [ ! -f .env ]; then
  echo "Missing .env — run bash scripts/deploy-aws.sh first."
  exit 1
fi

API_URL="http://${PUBLIC_IP}:${API_PORT}"
ADMIN_URL="http://${PUBLIC_IP}:${ADMIN_PORT}"

set_kv() {
  local key="$1"
  local val="$2"
  if grep -q "^${key}=" .env 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    echo "${key}=${val}" >> .env
  fi
}

set_kv "API_HOST_PORT" "$API_PORT"
set_kv "ADMIN_HOST_PORT" "$ADMIN_PORT"
set_kv "VITE_API_URL" "$API_URL"
set_kv "ALLOWED_HOSTS" "${PUBLIC_IP},localhost,127.0.0.1"
set_kv "CORS_ALLOW_ALL_ORIGINS" "False"
set_kv "CORS_ALLOWED_ORIGINS" "${ADMIN_URL},${API_URL}"

echo "=== .env ==="
grep -E '^(VITE_API_URL|API_HOST_PORT|ADMIN_HOST_PORT|ALLOWED_HOSTS|CORS_ALLOWED_ORIGINS)=' .env

echo "=== Rebuild admin (nginx /api proxy + JS fix) ==="
if ! docker compose -f docker-compose.aws.yml build --no-cache admin; then
  echo "Retrying admin build without BuildKit..."
  DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 \
    docker compose -f docker-compose.aws.yml build --no-cache admin
fi

echo "=== Restart api + admin ==="
docker compose -f docker-compose.aws.yml up -d --force-recreate api admin

echo "=== runtime-config.js ==="
curl -sf "http://127.0.0.1:${ADMIN_PORT}/runtime-config.js" || true
echo ""
docker compose -f docker-compose.aws.yml ps

echo "=== Health ==="
curl -sf "http://127.0.0.1:${API_PORT}/api/health/" && echo ""
curl -sI "http://127.0.0.1:${ADMIN_PORT}/" | head -1

echo ""
echo "Open: ${ADMIN_URL}/login  (hard refresh: Ctrl+Shift+R)"
echo "API:  ${API_URL}/api/health/"