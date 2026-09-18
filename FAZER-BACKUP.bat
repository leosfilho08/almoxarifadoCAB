@echo off
chcp 65001 >nul
title GAP - Backup
cd /d "%~dp0backend"
node scripts\backup.js
echo.
echo Os backups ficam em backend\backups
pause
