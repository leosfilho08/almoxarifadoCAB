@echo off
chcp 65001 >nul
title GAP - Enviar para o GitHub
cd /d "%~dp0"
where git >nul 2>nul || (echo Instale o Git: https://git-scm.com/download/win & pause & exit /b 1)
echo ============================================================
echo   ENVIAR O PROJETO PARA O GITHUB
echo ============================================================
echo 1) Em https://github.com/new crie um repositorio VAZIO (sem README), ex.: gap-cab
echo 2) Copie o endereco, ex.: https://github.com/SEU-USUARIO/gap-cab.git
echo.
set /p URL="Cole aqui o endereco do repositorio: "
if not exist ".git" (git init -b main & git add -A & git commit -m "GAP CAB v3")
git remote remove origin >nul 2>nul
git remote add origin %URL%
git branch -M main
echo.
echo O Git vai abrir o login do GitHub no navegador (use a sua conta).
git push -u origin main
echo.
if errorlevel 1 (echo Falha no envio. Veja a secao "Enviar para o GitHub" no README.) else (echo Projeto enviado com sucesso!)
pause
