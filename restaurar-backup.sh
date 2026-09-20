#!/usr/bin/env bash
# Restaura backup do MongoDB Compass / mongoexport / mongodump / do próprio sistema.
# Uso:  ./restaurar-backup.sh                                (modo interativo)
#       ./restaurar-backup.sh /caminho/backup --replace      (substitui as coleções)
#       ./restaurar-backup.sh /caminho/backup --replace --yes (sem confirmação)
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
verificar_node
preparar_env
verificar_mongo

PASTA="${1:-}"; shift || true
OPCOES=("$@")

if [ -z "$PASTA" ]; then
    echo "============================================================"
    echo "  RESTAURAR BACKUP (MongoDB Compass / mongodump / sistema)"
    echo "============================================================"
    read -r -p "Caminho da pasta (ou arquivo) do backup: " PASTA
    echo
    echo "  1 - SUBSTITUIR (recomendado em banco novo: apaga as coleções do backup e recria)"
    echo "  2 - MESCLAR   (insere/atualiza pelo ID, sem apagar nada)"
    read -r -p "Escolha 1 ou 2: " OPC
    [ "$OPC" = "1" ] && OPCOES=(--replace) || OPCOES=()
fi

PASTA="${PASTA%\"}"; PASTA="${PASTA#\"}"; PASTA="${PASTA/#\~/$HOME}"
[ -e "$PASTA" ] || { erro "Caminho não encontrado: $PASTA"; exit 1; }
cd "$BACKEND"
node scripts/restore-backup.js "$PASTA" "${OPCOES[@]}"
