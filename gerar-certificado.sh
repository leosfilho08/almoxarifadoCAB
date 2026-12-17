#!/usr/bin/env bash
# Gera o certificado HTTPS do GAP para a rede da escola (câmera ao vivo e instalação como app).
# Uso:  ./gerar-certificado.sh [ip-ou-nome-extra ...]
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
verificar_node
preparar_env
cd "$BACKEND"
node scripts/gerar-certificado.js "$@"
