#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "還沒有安裝 Node.js，請先到 https://nodejs.org 下載 LTS 版"; open https://nodejs.org; read -r; exit 1; fi
[ -d node_modules/esbuild ] || npm ci --omit=dev
node tools/play.mjs "$@"
