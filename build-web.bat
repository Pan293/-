@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
set "ENVDIR=%ROOT%..\Reciter-env"
set "PATH=%ENVDIR%;%PATH%"
cd /d "%ROOT%"
"%ENVDIR%\node.exe" "%ENVDIR%\npm\bin\npm-cli.js" run build
echo.
echo Build done: dist\
pause
