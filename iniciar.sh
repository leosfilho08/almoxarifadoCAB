#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  GAP · Colégio Americano Batista — iniciar o sistema (Linux/macOS)
#  Uso:  ./iniciar.sh
# ─────────────────────────────────────────────────────────────
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
verificar_node
preparar_env
preparar_dependencias
verificar_mongo

PORTA="$(grep -E '^PORT=' "$BACKEND/.env" | head -1 | cut -d= -f2 | tr -d '\r"')"
PORTA="${PORTA:-4000}"
IP="$( (hostname -I 2>/dev/null || ipconfig getifaddr en0 2>/dev/null) | awk '{print $1}')"

echo
ok "Sistema GAP iniciando..."
echo "   Neste computador: http://localhost:${PORTA}"
[ -n "${IP:-}" ] && echo "   Na rede:          http://${IP}:${PORTA}"
echo "   Para encerrar, pressione Ctrl+C."
echo
cd "$BACKEND"
exec node index.js
