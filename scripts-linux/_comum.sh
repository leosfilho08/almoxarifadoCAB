#!/usr/bin/env bash
# Funções comuns dos scripts Linux do GAP
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$RAIZ/backend"
FRONTEND="$RAIZ/frontend"

cor() { printf '\033[%sm%s\033[0m\n' "$1" "$2"; }
ok()   { cor "1;32" "✔ $*"; }
info() { cor "1;36" "➜ $*"; }
erro() { cor "1;31" "✖ $*" >&2; }

verificar_node() {
    if ! command -v node >/dev/null 2>&1; then
        erro "Node.js não encontrado. Instale a versão 20 ou 22 LTS:"
        echo "   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
        exit 1
    fi
    local major
    major="$(node -p 'process.versions.node.split(".")[0]')"
    if [ "$major" -lt 18 ]; then erro "Node.js $major é antigo. Use a versão 18 ou superior."; exit 1; fi
}

preparar_env() {
    [ -f "$BACKEND/.env" ] || { cp "$BACKEND/.env.example" "$BACKEND/.env"; info "Arquivo backend/.env criado a partir do exemplo."; }
}

preparar_dependencias() {
    if [ ! -d "$BACKEND/node_modules" ]; then
        info "Instalando dependências do servidor..."
        (cd "$BACKEND" && npm install --omit=dev --no-audit --no-fund)
    fi
    if [ ! -f "$FRONTEND/dist/index.html" ]; then
        info "Compilando a interface..."
        (cd "$FRONTEND" && { [ -d node_modules ] || npm install --no-audit --no-fund; } && npm run build)
    fi
}

verificar_mongo() {
    local uri host port
    uri="$(grep -E '^MONGO_URI=' "$BACKEND/.env" | head -1 | cut -d= -f2- | tr -d '\r"')"
    host="$(echo "$uri" | sed -E 's#mongodb://([^@/]*@)?([^:/,]+).*#\2#')"
    port="$(echo "$uri" | sed -nE 's#mongodb://([^@/]*@)?[^:/,]+:([0-9]+).*#\2#p')"
    port="${port:-27017}"
    if command -v timeout >/dev/null && ! timeout 3 bash -c "</dev/tcp/$host/$port" 2>/dev/null; then
        erro "MongoDB não responde em $host:$port."
        echo "   Inicie o serviço:  sudo systemctl start mongod"
        exit 1
    fi
}
