@echo off
chcp 65001 >nul
title Servidor Local LAN - TWD Universe RPG
set "ROOT=%~dp0"
set "PORT=3000"

where node >nul 2>nul
if not errorlevel 1 goto :USAR_NODE

set "PYTHON_EXE="
for /f "delims=" %%P in ('where python 2^>nul') do call :TESTAR_PYTHON "%%P"
if defined PYTHON_EXE goto :USAR_PYTHON

goto :USAR_POWERSHELL

:TESTAR_PYTHON
if defined PYTHON_EXE exit /b 0
"%~1" -c "import sys; sys.exit(0 if sys.version_info[0]>=3 else 1)" >nul 2>nul
if not errorlevel 1 set "PYTHON_EXE=%~1"
exit /b 0

:USAR_NODE
echo [TWD RPG] Iniciando Servidor LAN via Node.js na porta %PORT%...
start "" "http://localhost:%PORT%/"
node "%ROOT%server\server.js"
echo.
pause
exit /b 0

:USAR_PYTHON
echo [TWD RPG] Iniciando Servidor LAN via Python 3 na porta %PORT%...
echo [TWD RPG] Executavel: "%PYTHON_EXE%"
"%PYTHON_EXE%" "%ROOT%server\server_lan.py" --port %PORT%
echo.
pause
exit /b 0

:USAR_POWERSHELL
echo [TWD RPG] Iniciando Servidor LAN via PowerShell / .NET na porta %PORT%...
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%server\servidor-lan.ps1" -Port %PORT%
echo.
pause
exit /b 0
