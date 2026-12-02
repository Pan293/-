@echo off
setlocal
set "ROOT=%~dp0"
set "ENVDIR="
if exist "%ROOT%..\Reciter-env\node.exe" set "ENVDIR=%ROOT%..\Reciter-env"
if not defined ENVDIR if exist "%ROOT%..\..\Reciter-env\node.exe" set "ENVDIR=%ROOT%..\..\Reciter-env"
if not defined ENVDIR if exist "C:\Users\pan\Documents\Reciter-env\node.exe" set "ENVDIR=C:\Users\pan\Documents\Reciter-env"
if not defined ENVDIR goto noenv
set "PATH=%ENVDIR%;%PATH%"
if not exist "%ROOT%node_modules" goto nomod
cd /d "%ROOT%"
start "" "http://127.0.0.1:14210/"
"%ENVDIR%\node.exe" "%ENVDIR%\npm\bin\npm-cli.js" run dev
pause
goto :eof

:noenv
echo [ERROR] Reciter-env not found next to the project folder.
pause
exit /b 1

:nomod
echo [ERROR] node_modules missing. Run npm install first.
pause
exit /b 1
