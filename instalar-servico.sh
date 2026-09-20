#!/usr/bin/env bash
# Instala o GAP como serviço systemd (inicia com o computador e reinicia em caso de falha).
# Uso: sudo ./instalar-servico.sh [usuario]
source "$(dirname "${BASH_SOURCE[0]}")/scripts-linux/_comum.sh"
[ "$(id -u)" -eq 0 ] || { erro "Execute com sudo: sudo ./instalar-servico.sh"; exit 1; }
verificar_node
preparar_env
preparar_dependencias
USUARIO="${1:-${SUDO_USER:-root}}"
NODE_BIN="$(command -v node)"
cat > /etc/systemd/system/gap-cab.service <<UNIT
[Unit]
Description=GAP - Almoxarifado e Patrimonio (Colegio Americano Batista)
After=network-online.target mongod.service
Wants=network-online.target

[Service]
Type=simple
User=$USUARIO
WorkingDirectory=$BACKEND
ExecStart=$NODE_BIN index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
UNIT
chown -R "$USUARIO" "$RAIZ" 2>/dev/null || true
systemctl daemon-reload
systemctl enable --now gap-cab.service
sleep 2
systemctl --no-pager --lines=5 status gap-cab.service || true
ok "Serviço instalado. Comandos úteis:"
echo "   sudo systemctl status gap-cab     # situação"
echo "   sudo systemctl restart gap-cab    # reiniciar"
echo "   journalctl -u gap-cab -f          # ver registros (logs)"
echo "   Firewall (se ativo): sudo ufw allow 4000/tcp && sudo ufw allow 3000/tcp"
