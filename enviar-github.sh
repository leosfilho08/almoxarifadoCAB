#!/usr/bin/env bash
# Atualiza o repositório do GitHub com o GAP v3, preservando o histórico anterior.
# Uso: ./enviar-github.sh [https://github.com/leosfilho08/almoxarifadoCAB.git]
set -e
cd "$(dirname "$0")"
URL="${1:-https://github.com/leosfilho08/almoxarifadoCAB.git}"
[ -d .git ] || { git init -b main && git add -A && git commit -m "GAP CAB v3"; }
git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "$URL"
git fetch origin
RB=$(git ls-remote --symref origin HEAD | awk '/^ref:/ {sub("refs/heads/","",$2); print $2}')
if [ -z "$RB" ]; then git push -u origin main; exit 0; fi
git tag -f versao-anterior-v2 "origin/$RB"
git push -f origin versao-anterior-v2
git merge -s ours --allow-unrelated-histories "origin/$RB" -m "Atualização para o GAP v3 (histórico anterior preservado)" || true
git push -u origin "main:$RB"
