#!/usr/bin/env bash
# Envia o projeto para um repositório VAZIO do GitHub (Linux/macOS).
# Uso: ./enviar-github.sh https://github.com/SEU-USUARIO/gap-cab.git
set -e
cd "$(dirname "$0")"
URL="${1:?Informe o endereço do repositório}"
[ -d .git ] || { git init -b main && git add -A && git commit -m "GAP CAB v3"; }
git remote remove origin 2>/dev/null || true
git remote add origin "$URL"
git branch -M main
git push -u origin main
