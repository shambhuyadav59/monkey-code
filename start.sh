#!/bin/bash
# SAAM Architect Project OS — single-command startup
# Builds the frontend and starts the backend (which serves the built frontend + API on one port).

set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT/backend"
FRONTEND_DIR="$ROOT/frontend"
PORT="${PORT:-3001}"

echo "→ SAAM Architect Project OS"

if [ ! -d "$BACKEND_DIR/node_modules" ]; then
  echo "→ Installing backend dependencies…"
  (cd "$BACKEND_DIR" && npm install --no-audit --no-fund)
fi

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo "→ Installing frontend dependencies…"
  (cd "$FRONTEND_DIR" && npm install --no-audit --no-fund)
fi

echo "→ Building frontend…"
(cd "$FRONTEND_DIR" && npm run build)

echo "→ Starting backend on http://localhost:$PORT"
cd "$BACKEND_DIR"
exec node src/index.js
