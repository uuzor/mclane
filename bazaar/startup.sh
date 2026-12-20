#!/bin/sh
# Dev server for the agent runtime. The platform proxies https://work-<id>.prod-runtime.all-hands.dev
# to port 12000, so vite must listen there instead of the default 8080.
set -eu
cd "$(dirname "$0")"
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:12000/; then
  exit 0
fi
PATH="$PWD/node_modules/.bin:$PATH" npm run dev -- --port 12000 >>/tmp/app-startup.log 2>&1 &
