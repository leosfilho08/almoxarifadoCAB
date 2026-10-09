#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# GAP — Diagnóstico de rede
# Use quando o sistema abre neste computador mas NÃO abre nos outros aparelhos.
# Testa, em ordem, cada ponto onde a conexão pode falhar e diz o que fazer.
# ─────────────────────────────────────────────────────────────────────────────
cd "$(dirname "$0")"
VERDE='\033[1;32m'; VERM='\033[1;31m'; AMAR='\033[1;33m'; AZUL='\033[1;36m'; FIM='\033[0m'
ok()    { printf "${VERDE}✔ %s${FIM}\n" "$*"; }
falha() { printf "${VERM}✖ %s${FIM}\n" "$*"; PROBLEMAS=$((PROBLEMAS+1)); }
aviso() { printf "${AMAR}! %s${FIM}\n" "$*"; }
info()  { printf "${AZUL}➜ %s${FIM}\n" "$*"; }
PROBLEMAS=0

PORTA=$(grep -E '^PORT=' backend/.env 2>/dev/null | cut -d= -f2 | tr -d '[:space:]'); PORTA=${PORTA:-4000}
PORTA_WEB=$(grep -E '^WEB_PORT=' backend/.env 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')

echo; info "Diagnóstico de rede do GAP (porta $PORTA${PORTA_WEB:+ e $PORTA_WEB})"; echo

# 1) O sistema está rodando?
echo "1) O sistema está rodando neste computador?"
if curl -s --max-time 4 "http://127.0.0.1:$PORTA/api/public/saude" | grep -q '"ok":true'; then
    ok "Sim, responde em http://localhost:$PORTA"
else
    falha "Não responde em localhost:$PORTA. Abra o sistema com ./iniciar.sh e deixe a janela aberta."
    echo; exit 1
fi

# 2) Está ouvindo a rede ou só este computador?
echo; echo "2) Está aceitando conexões da rede?"
if command -v ss >/dev/null; then
    LINHA=$(ss -ltn 2>/dev/null | awk -v p=":$PORTA" '$4 ~ p"$"')
    if echo "$LINHA" | grep -qE '0\.0\.0\.0|\*|\[::\]'; then ok "Sim, aceita conexões de qualquer endereço da rede"
    elif [ -n "$LINHA" ]; then falha "Só aceita conexões deste computador ($LINHA)"
    else aviso "Não consegui confirmar (comando ss sem permissão)"; fi
else
    aviso "Comando ss não disponível; pulando esta verificação (o sistema já é configurado para aceitar a rede)."
fi

# 3) Endereço na rede e conflito com o roteador
echo; echo "3) Endereço deste computador na rede"
IP=$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^(192\.168|10\.|172\.(1[6-9]|2[0-9]|3[01]))\.' | head -1)
ROTEADOR=$(ip route 2>/dev/null | awk '/^default/ {print $3; exit}')
if [ -z "$IP" ]; then falha "Este computador não tem endereço de rede local. Confira o cabo ou o Wi-Fi."
else
    ok "Endereço: $IP   (roteador: ${ROTEADOR:-não identificado})"
    if [ -n "$ROTEADOR" ] && [ "$IP" = "$ROTEADOR" ]; then
        falha "O computador está com o MESMO endereço do roteador ($IP). Isso derruba a rede. Configure outro IP."
    fi
    case "$IP" in *.1|*.254) aviso "O final .${IP##*.} costuma ser do roteador. Se der conflito, reserve outro IP para este computador no roteador.";; esac
    if curl -s --max-time 4 "http://$IP:$PORTA/api/public/saude" | grep -q '"ok":true'; then ok "Responde pelo endereço de rede: http://$IP:$PORTA"
    else falha "Não responde pelo próprio endereço de rede (http://$IP:$PORTA)."; fi
fi

# 4) Firewall
echo; echo "4) Firewall"
if command -v ufw >/dev/null 2>&1; then
    STATUS=$(sudo -n ufw status 2>/dev/null || ufw status 2>/dev/null)
    if [ -z "$STATUS" ]; then
        aviso "Não consegui ler o firewall sem senha. Rode: sudo ufw status"
    elif echo "$STATUS" | grep -qi "inactive\|inativo"; then
        ok "Firewall (ufw) desligado — não bloqueia o sistema"
    elif echo "$STATUS" | grep -qE "^$PORTA(/tcp)?[[:space:]]+(ALLOW|PERMITIR)"; then
        ok "Firewall ligado e a porta $PORTA está liberada"
    else
        falha "Firewall LIGADO e a porta $PORTA NÃO está liberada — esta é a causa mais comum."
        echo "     Para liberar só para a rede local, rode:"
        REDE=$(echo "$IP" | awk -F. '{print $1"."$2"."$3".0/24"}')
        echo "       sudo ufw allow from $REDE to any port $PORTA proto tcp"
        [ -n "$PORTA_WEB" ] && echo "       sudo ufw allow from $REDE to any port $PORTA_WEB proto tcp"
        if [ "$1" = "--liberar" ]; then
            sudo ufw allow from "$REDE" to any port "$PORTA" proto tcp && ok "Porta $PORTA liberada para $REDE"
            [ -n "$PORTA_WEB" ] && sudo ufw allow from "$REDE" to any port "$PORTA_WEB" proto tcp
        else
            echo "     (ou rode este diagnóstico com --liberar para fazer isso automaticamente)"
        fi
    fi
elif command -v firewall-cmd >/dev/null 2>&1; then
    aviso "Firewall do tipo firewalld. Para liberar: sudo firewall-cmd --add-port=$PORTA/tcp --permanent && sudo firewall-cmd --reload"
else
    ok "Nenhum firewall conhecido ativo"
fi

# Resultado
echo
if [ "$PROBLEMAS" -eq 0 ]; then
    ok "Este computador está pronto para receber conexões."
    echo
    echo "   Se outro aparelho ainda não abre, o problema está no caminho até ele:"
    echo "   • Confira se o aparelho está no MESMO Wi-Fi (redes de visitantes isolam os aparelhos)."
    echo "   • No navegador do aparelho, abra:  http://${IP:-IP-DO-SERVIDOR}:$PORTA/api/public/saude"
    echo "     Aparecendo \"ok\": a rede está funcionando e o problema é o endereço digitado ou o cache (Ctrl+F5)."
    echo "     Não abrindo: o roteador está isolando os aparelhos (\"isolamento de clientes\"/\"AP isolation\")."
else
    falha "Encontrei $PROBLEMAS problema(s) acima. Corrija e rode o diagnóstico de novo."
fi
echo
