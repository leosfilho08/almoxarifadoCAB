@echo off
chcp 65001 >nul
title GAP - Restaurar backup
cd /d "%~dp0backend"
if not exist ".env" copy ".env.example" ".env" >nul
echo ============================================================
echo   RESTAURAR BACKUP (MongoDB Compass / mongodump / sistema)
echo ============================================================
echo.
echo Informe a PASTA com os arquivos .json exportados pelo Compass
echo (ou arraste a pasta para esta janela e pressione Enter):
set /p PASTA="> "
set PASTA=%PASTA:"=%
echo.
echo Modo:
echo   1 - SUBSTITUIR (recomendado em banco novo: apaga as colecoes do backup e recria)
echo   2 - MESCLAR   (insere/atualiza pelo ID, sem apagar nada)
set /p MODO="Escolha 1 ou 2: "
if "%MODO%"=="1" (node scripts\restore-backup.js "%PASTA%" --replace) else (node scripts\restore-backup.js "%PASTA%")
echo.
pause
