#!/usr/bin/env bash
# Roda TODAS as verificações antes de colocar uma versão no ar:
# testes do servidor, checagem de tipos, testes da interface e compilação.
set -e
cd "$(dirname "$0")"
echo "==> 1/4 Testes do servidor";   (cd backend && npm test --silent)
echo "==> 2/4 Checagem de tipos";     (cd frontend && npx tsc --noEmit -p .)
echo "==> 3/4 Testes da interface";   (cd frontend && npx vitest run)
echo "==> 4/4 Compilação";            (cd frontend && npm run build --silent)
echo ""
echo "✔ Tudo certo: esta versão pode ir para o servidor."
