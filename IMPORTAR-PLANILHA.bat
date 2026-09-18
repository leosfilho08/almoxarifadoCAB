@echo off
chcp 65001 >nul
title GAP - Importar planilha patrimonial
cd /d "%~dp0backend"
echo Importa os 1.415 bens da Ficha Patrimonial, criando LOCAIS e SETORES.
echo Bens que ja existem (mesma etiqueta) NAO sao alterados.
echo.
node scripts\import-planilha.js
echo.
pause
