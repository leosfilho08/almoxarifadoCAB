#!/usr/bin/env bash
# Atualiza o repositório do GitHub com o GAP v3, preservando o histórico anterior.
# Uso:  ./enviar-github.sh [https://github.com/leosfilho08/almoxarifadoCAB.git]
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
cd "$RAIZ"
command -v git >/dev/null || { erro "Git não encontrado. Instale com: sudo apt install git"; exit 1; }

URL="${1:-https://github.com/leosfilho08/almoxarifadoCAB.git}"
info "Repositório: $URL"

[ -d .git ] || { git init -b main && git add -A && git commit -m "GAP CAB v3"; }
git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "$URL"

info "Conectando ao GitHub (pode ser pedido o seu login)..."
git fetch origin || { erro "Não foi possível acessar o repositório. Verifique o endereço e o login."; exit 1; }

RAMO="$(git ls-remote --symref origin HEAD | awk '/^ref:/ {sub("refs/heads/","",$2); print $2}')"
if [ -z "$RAMO" ]; then
    info "Repositório vazio: enviando pela primeira vez..."
    git push -u origin main
else
    info "Ramo principal do GitHub: $RAMO"
    info "Criando etiqueta de segurança \"versao-anterior-v2\" com o código atual do GitHub..."
    git tag -f versao-anterior-v2 "origin/$RAMO" >/dev/null
    git push -f origin versao-anterior-v2
    info "Unindo históricos (o histórico antigo é preservado; o conteúdo passa a ser o da v3)..."
    git merge -s ours --allow-unrelated-histories "origin/$RAMO" -m "Atualização para o GAP v3 (histórico anterior preservado)" >/dev/null 2>&1 || true
    git push -u origin "main:$RAMO"
fi
ok "Repositório atualizado. Versão antiga disponível na etiqueta versao-anterior-v2."
