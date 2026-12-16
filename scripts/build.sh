#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
cd "$project_root"
node scripts/bundle.mjs
cp -r drizzle "$dist_root/"
cp "$project_root/worker/index.js" "$dist_root/server/index.js"
if test -f .openai/hosting.json; then cp .openai/hosting.json dist/.openai/; else echo "{}" > dist/.openai/hosting.json; fi

echo "Built $dist_root"
