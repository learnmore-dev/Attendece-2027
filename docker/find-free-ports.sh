#!/bin/sh
# Run on Linux server (AWS EC2): bash docker/find-free-ports.sh
# Prints candidate ports that are not listening on 0.0.0.0 / :: 

check_port() {
  port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -tln 2>/dev/null | grep -qE ":${port}\b" && return 1
  elif command -v netstat >/dev/null 2>&1; then
    netstat -tln 2>/dev/null | grep -qE ":${port}\b" && return 1
  fi
  return 0
}

echo "=== Ports already in use (listen) ==="
if command -v ss >/dev/null 2>&1; then
  ss -tln | awk 'NR>1 {print $4}' | sed 's/.*://' | sort -n | uniq | head -40
else
  netstat -tln 2>/dev/null | awk '/LISTEN/ {print $4}' | sed 's/.*://' | sort -n | uniq | head -40
fi

echo ""
echo "=== FREE from common SmartAttend candidates ==="
for p in 8000 8080 8001 8081 8800 8808 9000 9001 18000 18080 18100 18180; do
  if check_port "$p"; then
    echo "FREE  $p"
  else
    echo "BUSY  $p"
  fi
done

echo ""
echo "=== First 5 free in 18000-18100 (suggested for production) ==="
n=0
p=18000
while [ "$p" -le 18100 ]; do
  if check_port "$p"; then
    echo "FREE  $p"
    n=$((n + 1))
    [ "$n" -ge 5 ] && break
  fi
  p=$((p + 1))
done