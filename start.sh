#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 Node.js，请先安装 Node.js (https://nodejs.org/)"
  exit 1
fi
echo "正在启动皮卡鱼象棋本地版（自动启用原生 Pikafish 引擎，无需安装依赖）..."
node server.mjs
