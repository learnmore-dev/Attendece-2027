#!/bin/bash
# Pull latest main and rebuild containers (keeps existing .env).
# Used on EC2 and from GitHub Actions SSH step.
set -euo pipefail

ROOT="${DEPLOY_PATH:-${HOME}/attendence}"
cd "$ROOT"

if [ ! -f docker-compose.aws.yml ]; then
  echo "Missing docker-compose.aws.yml in $ROOT — git pull or clone repo first."
  exit 1
fi

if [ ! -f .env ]; then
  echo "Missing .env. On server create it (see docker/env.aws.example) or run: bash scripts/deploy-aws.sh"
  exit 1
fi

# shellcheck disable=SC1091
set -a
. ./.env
set +a

API_PORT="${API_HOST_PORT:-18000}"

echo "=== Deploy SmartAttend @ $ROOT (API :$API_PORT) ==="
git fetch origin main
git reset --hard origin/main

docker compose -f docker-compose.aws.yml build api admin
docker compose -f docker-compose.aws.yml up -d api admin
docker compose -f docker-compose.aws.yml ps

echo "=== Health check ==="
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -sf "http://127.0.0.1:${API_PORT}/api/health/" >/dev/null; then
    curl -s "http://127.0.0.1:${API_PORT}/api/health/"
    echo ""
    echo "Deploy OK"
    exit 0
  fi
  sleep 3
done

echo "API health check failed"
docker compose -f docker-compose.aws.yml logs api --tail 80
exit 1