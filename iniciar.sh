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
# Aviso rápido: firewall ligado sem a porta liberada é a causa nº 1 de "não abre nos outros aparelhos"
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi "status: active"; then
    if ! ufw status 2>/dev/null | grep -qE "^${PORT:-4000}(/tcp)?[[:space:]]+ALLOW"; then
        printf '\033[1;33m! Firewall ligado: outros aparelhos podem não conseguir abrir o sistema.\n  Rode ./diagnostico-rede.sh para conferir e liberar a porta.\033[0m\n'
    fi
fi
IP="$( (hostname -I 2>/dev/null || ipconfig getifaddr en0 2>/dev/null) | awk '{print $1}')"

echo
ok "Sistema GAP iniciando..."
echo "   Neste computador: http://localhost:${PORTA}"
[ -n "${IP:-}" ] && echo "   Na rede:          http://${IP}:${PORTA}"
echo "   Para encerrar, pressione Ctrl+C."
echo
cd "$BACKEND"
exec node index.js
