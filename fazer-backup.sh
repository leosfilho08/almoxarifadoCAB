#!/usr/bin/env bash
# Gera um backup completo (um arquivo .json por coleção, formato do MongoDB Compass).
# Uso:  ./fazer-backup.sh [pasta-de-destino]
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
verificar_node
preparar_env
verificar_mongo
cd "$BACKEND"
node scripts/backup.js ${1:+"$1"}
