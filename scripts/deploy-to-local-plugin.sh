#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_DIST="${HOME}/.gemini/config/plugins/flow-duzenleyici/dist"
BACKUP_DIR="${HOME}/.gemini/config/flow-duzenleyici-backups/dist-$(date +%Y%m%d-%H%M%S)"

if [[ ! -d "${PLUGIN_DIST}" ]]; then
  echo "Target plugin dist directory not found: ${PLUGIN_DIST}" >&2
  exit 1
fi

if [[ ! -f "${ROOT_DIR}/dist/server.cjs" || ! -f "${ROOT_DIR}/dist/app.html" ]]; then
  echo "Build artifacts missing in ${ROOT_DIR}/dist. Run 'npm run build' first." >&2
  exit 1
fi

mkdir -p "$(dirname "${BACKUP_DIR}")"
cp -R "${PLUGIN_DIST}" "${BACKUP_DIR}"
echo "Backed up existing plugin dist to ${BACKUP_DIR}"

cp "${ROOT_DIR}/dist/server.cjs" "${PLUGIN_DIST}/server.cjs"
cp "${ROOT_DIR}/dist/app.html" "${PLUGIN_DIST}/app.html"

if [[ -d "${ROOT_DIR}/dist/workflows" ]]; then
  rm -rf "${PLUGIN_DIST}/workflows"
  cp -R "${ROOT_DIR}/dist/workflows" "${PLUGIN_DIST}/workflows"
fi

if [[ -d "${ROOT_DIR}/dist/plaza" ]]; then
  rm -rf "${PLUGIN_DIST}/plaza"
  cp -R "${ROOT_DIR}/dist/plaza" "${PLUGIN_DIST}/plaza"
fi

echo "Deployed build from ${ROOT_DIR}/dist to ${PLUGIN_DIST}"
echo "Restart the 'flow-duzenleyici-studio' MCP server under Customizations -> Flow Düzenleyici -> MCP."
