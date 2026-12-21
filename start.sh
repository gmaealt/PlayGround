#!/usr/bin/env bash
# Install, build and serve the static site in the foreground on PORT (default 3000).
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_ROOT="$(pwd -P)"
PORT="${PORT:-3000}"
: "${OPENCODE_WEB_DIR:?OPENCODE_WEB_DIR must be set}"

DIST_DIR="$PROJECT_ROOT/dist"
DEPS_STAMP="$OPENCODE_WEB_DIR/project-dependencies.sha256"
DEPLOY_FILE="$OPENCODE_WEB_DIR/deployment-output.json"

run() {
  echo "[timing] start.sh: $*"
  /usr/bin/time -p "$@"
}

run mkdir -p "$OPENCODE_WEB_DIR"

# Install dependencies when missing or when package manifests changed.
manifest_hash="$(sha256sum package.json package-lock.json 2>/dev/null | sha256sum | awk '{print $1}')"
installed_hash="$(cat "$DEPS_STAMP" 2>/dev/null | tr -d '[:space:]' || true)"
if [[ ! -f node_modules/vite/bin/vite.js || "$installed_hash" != "$manifest_hash" ]]; then
  if [[ -f package-lock.json ]]; then
    run npm ci --no-audit --no-fund
  else
    run npm install --no-audit --no-fund
  fi
  run sh -c 'printf "%s" "$1" > "$2"' _ "$manifest_hash" "$DEPS_STAMP"
fi

# Build so the served output always matches the checked-out source.
run npm run build
run test -f "$DIST_DIR/index.html"

# Publish the built static directory to the worker metadata location.
run tee "$DEPLOY_FILE" >/dev/null <<EOF
{"project":"$PROJECT_ROOT","directory":"$DIST_DIR"}
EOF

echo "[timing] start.sh: serving $DIST_DIR on 0.0.0.0:$PORT"
exec /usr/bin/time -p node "$PROJECT_ROOT/node_modules/vite/bin/vite.js" preview --host 0.0.0.0 --port "$PORT" --strictPort
