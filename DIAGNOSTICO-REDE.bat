@echo off
chcp 65001 >nul
title GAP - Diagnostico de rede
cd /d "%~dp0"
set PORTA=4000
for /f "tokens=2 delims==" %%a in ('findstr /b "PORT=" backend\.env 2^>nul') do set PORTA=%%a
echo.
echo  Diagnostico de rede do GAP (porta %PORTA%)
echo  Use quando o sistema abre neste computador mas NAO abre nos outros aparelhos.
echo.
echo 1) O sistema esta rodando?
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -TimeoutSec 4 http://127.0.0.1:%PORTA%/api/public/saude; if ($r.ok) { Write-Host '   OK - responde em http://localhost:%PORTA%' -ForegroundColor Green } } catch { Write-Host '   FALHA - nao responde. Abra o INICIAR.bat e deixe a janela aberta.' -ForegroundColor Red; exit 1 }" || goto :fim
echo.
echo 2) Endereco deste computador na rede:
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -match '^(192\.168|10\.|172\.)' } | ForEach-Object { Write-Host ('   ' + $_.IPAddress + '  (' + $_.InterfaceAlias + ')') }"
echo.
echo 3) Firewall do Windows:
powershell -NoProfile -Command "$r = Get-NetFirewallRule -DisplayName 'GAP - Almoxarifado' -ErrorAction SilentlyContinue; if ($r) { Write-Host '   OK - regra do GAP existe' -ForegroundColor Green } else { Write-Host '   A porta %PORTA% provavelmente esta BLOQUEADA (causa mais comum).' -ForegroundColor Yellow }"
echo.
set /p LIBERAR= Deseja liberar a porta %PORTA% no firewall para a rede local? (S/N): 
if /i "%LIBERAR%"=="S" (
    powershell -NoProfile -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -Command New-NetFirewallRule -DisplayName ''GAP - Almoxarifado'' -Direction Inbound -Protocol TCP -LocalPort %PORTA% -Profile Private,Domain -Action Allow'"
    echo   Pedido enviado. Confirme a janela de permissao do Windows.
)
echo.
echo  Teste no celular (mesmo Wi-Fi):  http://IP-ACIMA:%PORTA%/api/public/saude
echo  Aparecendo "ok", a rede funciona. Nao abrindo, confira se o aparelho esta no
echo  mesmo Wi-Fi (rede de visitantes isola os aparelhos).
:fim
echo.
pause
