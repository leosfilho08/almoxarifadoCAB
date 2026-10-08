@echo off
chcp 65001 >nul
title GAP - Verificar antes de atualizar
cd /d "%~dp0"
echo ==^> 1/4 Testes do servidor
cd backend & call npm test --silent || goto :erro
cd ..
echo ==^> 2/4 Checagem de tipos
cd frontend & call npx tsc --noEmit -p . || goto :erro
echo ==^> 3/4 Testes da interface
call npx vitest run || goto :erro
echo ==^> 4/4 Compilacao
call npm run build --silent || goto :erro
cd ..
echo.
echo  Tudo certo: esta versao pode ir para o servidor.
pause
exit /b 0
:erro
echo.
echo  ATENCAO: alguma verificacao falhou. NAO atualize o servidor com esta versao.
pause
exit /b 1
