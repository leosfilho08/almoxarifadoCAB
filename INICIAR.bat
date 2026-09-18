@echo off
chcp 65001 >nul
title GAP - Colegio Americano Batista
cd /d "%~dp0backend"
if not exist ".env" copy ".env.example" ".env" >nul
if not exist "node_modules" (
  echo Instalando dependencias do servidor...
  call npm install --omit=dev
)
if not exist "..\frontend\dist\index.html" (
  echo Compilando o frontend...
  pushd ..\frontend
  if not exist "node_modules" call npm install
  call npm run build
  popd
)
echo.
echo  Sistema GAP iniciando...  Acesse: http://localhost:4000
echo  Na rede, use o IP deste computador. Ex.: http://192.168.1.43:4000
echo  Para encerrar, feche esta janela.
echo.
node index.js
pause
