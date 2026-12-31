#!/bin/bash
# SmartAttend on AWS — uses host ports 18000 (API) and 18080 (admin), not 8000/8080.
# Run from repo root: bash scripts/deploy-aws.sh
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"

API_PORT="${API_HOST_PORT:-18000}"
ADMIN_PORT="${ADMIN_HOST_PORT:-18080}"

if command -v curl >/dev/null 2>&1; then
  PUBLIC_IP="$(curl -sf http://169.254.169.254/latest/meta-data/public-ipv4 || true)"
fi
PUBLIC_IP="${PUBLIC_IP:-127.0.0.1}"

port_free() {
  local p="$1"
  if command -v ss >/dev/null 2>&1; then
    ! ss -tln | grep -qE ":${p}\b"
  else
  ! netstat -tln 2>/dev/null | grep -qE ":${p}\b"
  fi
}

for p in "$API_PORT" "$ADMIN_PORT"; do
  if ! port_free "$p"; then
    echo "Port $p is already in use. Set API_HOST_PORT / ADMIN_HOST_PORT and retry."
    echo "Example: API_HOST_PORT=18100 ADMIN_HOST_PORT=18180 bash scripts/deploy-aws.sh"
    ss -tlnp | grep ":$p " || true
    exit 1
  fi
done

if [ ! -f docker-compose.aws.yml ]; then
  echo "Missing docker-compose.aws.yml — git pull latest attendence repo first."
  exit 1
fi

SECRET="$(openssl rand -hex 32)"
cat > .env <<EOF
API_HOST_PORT=${API_PORT}
ADMIN_HOST_PORT=${ADMIN_PORT}
VITE_API_URL=http://${PUBLIC_IP}:${API_PORT}
SECRET_KEY=${SECRET}
DEBUG=False
ALLOWED_HOSTS=${PUBLIC_IP},localhost,127.0.0.1
CORS_ALLOW_ALL_ORIGINS=False
CORS_ALLOWED_ORIGINS=http://${PUBLIC_IP}:${ADMIN_PORT},http://${PUBLIC_IP}:${API_PORT}
EOF

echo "=== .env written (API :${API_PORT}, admin :${ADMIN_PORT}) ==="
grep -E '^(API_HOST_PORT|ADMIN_HOST_PORT|VITE_API_URL|ALLOWED_HOSTS)=' .env

docker compose -f docker-compose.aws.yml down 2>/dev/null || true
docker compose -f docker-compose.aws.yml build admin api
docker compose -f docker-compose.aws.yml up -d api admin
docker compose -f docker-compose.aws.yml ps

echo ""
echo "Local checks:"
curl -sf "http://127.0.0.1:${API_PORT}/api/health/" && echo ""
curl -sI "http://127.0.0.1:${ADMIN_PORT}/" | head -1
echo ""
echo "Open in browser: http://${PUBLIC_IP}:${ADMIN_PORT}  (API: :${API_PORT})"
echo "AWS Security Group: allow inbound TCP ${API_PORT} and ${ADMIN_PORT}"