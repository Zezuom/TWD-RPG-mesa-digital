#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"
PORT="${PORT:-3000}"

abrir_navegador() {
    local url="http://localhost:${PORT}/"
    sleep 1
    if command -v xdg-open >/dev/null 2>&1; then
        xdg-open "$url" >/dev/null 2>&1 || true
    elif command -v open >/dev/null 2>&1; then
        open "$url" >/dev/null 2>&1 || true
    fi
}

if command -v node >/dev/null 2>&1; then
    echo "[TWD RPG] Iniciando Servidor LAN via Node.js na porta ${PORT}..."
    (abrir_navegador) &
    exec node "server/server.js"
elif command -v python3 >/dev/null 2>&1; then
    echo "[TWD RPG] Node.js não encontrado. Usando fallback completo Python 3 na porta ${PORT}..."
    (abrir_navegador) &
    exec python3 "server/server_lan.py" --port "$PORT"
else
    echo "[TWD RPG] Erro: instale Node.js (recomendado) ou Python 3 para iniciar o servidor LAN." >&2
    exit 1
fi
