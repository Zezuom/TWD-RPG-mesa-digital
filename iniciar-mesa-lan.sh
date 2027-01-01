#!/usr/bin/env bash
diretorioScript="$(cd "$(dirname "$0")" && pwd)"
cd "${diretorioScript}" || exit 1
portaServidor=3000
caminhoServidor="server/server.js"

(sleep 1 && xdg-open "http://localhost:${portaServidor}" >/dev/null 2>&1) &
node "${caminhoServidor}"
