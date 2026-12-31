#!/bin/sh
set -e

# Optional override; default admin JS uses same-origin /api via nginx.
URL="${VITE_API_URL:-}"
printf 'window.__SMARTATTEND_API_URL__="%s";\n' "$URL" > /usr/share/nginx/html/runtime-config.js

exec /docker-entrypoint.sh nginx -g 'daemon off;'