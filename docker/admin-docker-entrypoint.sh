#!/bin/sh
set -e

URL="${VITE_API_URL:-http://127.0.0.1:18000}"
# Written on every container start from .env — no admin image rebuild needed to change API URL.
printf 'window.__SMARTATTEND_API_URL__="%s";\n' "$URL" > /usr/share/nginx/html/runtime-config.js

exec /docker-entrypoint.sh nginx -g 'daemon off;'