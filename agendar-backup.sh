#!/usr/bin/env bash
# Agenda backup diário (cron, 22h) guardando os últimos 30 dias. Uso: ./agendar-backup.sh [PASTA-DESTINO]
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
DEST="${1:-$BACKEND/backups}"
mkdir -p "$DEST"
LINHA="0 22 * * * cd \"$BACKEND\" && $(command -v node) scripts/backup.js \"$DEST/backup_\$(date +\\%F)\" >> \"$DEST/backup.log\" 2>&1 && find \"$DEST\" -maxdepth 1 -name 'backup_*' -mtime +30 -exec rm -rf {} +"
( crontab -l 2>/dev/null | grep -v 'scripts/backup.js' ; echo "$LINHA" ) | crontab -
ok "Backup diário agendado às 22h em: $DEST (mantém 30 dias)"
crontab -l | grep backup.js
