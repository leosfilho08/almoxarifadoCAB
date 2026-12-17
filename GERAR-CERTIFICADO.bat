@echo off
chcp 65001 >nul
title GAP - Gerar certificado HTTPS
cd /d "%~dp0backend"
echo.
echo  Gerando o certificado HTTPS do GAP para a rede da escola.
echo  Isso liga a camera ao vivo e a instalacao como aplicativo nos celulares.
echo.
node scripts\gerar-certificado.js %*
echo.
pause
