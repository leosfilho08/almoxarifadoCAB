#!/usr/bin/env bash
# Importa os 1.415 bens da Ficha Patrimonial, criando LOCAIS e SETORES.
# Bens já cadastrados (mesma etiqueta) NÃO são alterados.
# Uso:  ./importar-planilha.sh [arquivo.json]
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
verificar_node
preparar_env
verificar_mongo
cd "$BACKEND"
node scripts/import-planilha.js ${1:+"$1"}
