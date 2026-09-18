@echo off
chcp 65001 >nul
setlocal
title GAP - Enviar para o GitHub
cd /d "%~dp0"
where git >nul 2>nul || (echo Instale o Git: https://git-scm.com/download/win & pause & exit /b 1)
echo ============================================================
echo   ATUALIZAR O REPOSITORIO DO GITHUB COM O GAP v3
echo ============================================================
set URL=https://github.com/leosfilho08/almoxarifadoCAB.git
echo Repositorio: %URL%
set /p NOVO="Pressione Enter para confirmar ou cole outro endereco: "
if not "%NOVO%"=="" set URL=%NOVO%
if not exist ".git" (git init -b main & git add -A & git commit -m "GAP CAB v3")
git branch -M main
git remote remove origin >nul 2>nul
git remote add origin %URL%
echo.
echo Conectando ao GitHub (o navegador pode abrir para voce entrar na sua conta)...
git fetch origin || (echo Nao foi possivel acessar o repositorio. Verifique o endereco e o login. & pause & exit /b 1)
set RB=
for /f "tokens=2" %%b in ('git ls-remote --symref origin HEAD ^| findstr /b "ref:"') do set RB=%%b
if defined RB set RB=%RB:refs/heads/=%
if not defined RB (
  echo Repositorio vazio: enviando pela primeira vez...
  git push -u origin main
  goto fim
)
echo Ramo principal do GitHub: %RB%
echo Criando etiqueta de seguranca "versao-anterior-v2" com o codigo atual do GitHub...
git tag -f versao-anterior-v2 origin/%RB% >nul
git push -f origin versao-anterior-v2
echo Unindo historicos (o historico antigo e preservado; o conteudo passa a ser o da v3)...
git merge -s ours --allow-unrelated-histories origin/%RB% -m "Atualizacao para o GAP v3 (historico anterior preservado)" >nul 2>nul
git push -u origin main:%RB%
:fim
echo.
if errorlevel 1 (echo Falha no envio. Veja a secao 10 do README.) else (echo Repositorio atualizado com sucesso! Versao antiga disponivel na etiqueta versao-anterior-v2.)
pause
