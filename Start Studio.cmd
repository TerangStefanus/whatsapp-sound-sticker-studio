@echo off
setlocal
cd /d "%~dp0"
set "STUDIO_NODE="
if defined NODE_EXE call :candidate "%NODE_EXE%"
if not defined STUDIO_NODE for /f "delims=" %%N in ('where node.exe 2^>nul') do if not defined STUDIO_NODE call :candidate "%%N"
if not defined STUDIO_NODE call :candidate "%ProgramFiles%\nodejs\node.exe"
if defined STUDIO_NODE goto launch

set "BUNDLE=node-v24.22.3-win-x64"
set "STUDIO_NODE=%CD%\.runtime\%BUNDLE%\node.exe"
if exist "%STUDIO_NODE%" goto launch
echo Setting up Node.js for Studio. This is needed once.
if not exist ".runtime" mkdir ".runtime"
set "SCRATCH=.runtime\node-setup-%RANDOM%-%RANDOM%"
mkdir "%SCRATCH%" || goto failed
set "STUDIO_ARCHIVE=%SCRATCH%\node.zip"
curl.exe --fail --silent --show-error --location --retry 2 "https://nodejs.org/dist/v24.22.3/%BUNDLE%.zip" --output "%STUDIO_ARCHIVE%" || goto failed
powershell.exe -NoProfile -Command "if ((Get-FileHash -LiteralPath $env:STUDIO_ARCHIVE -Algorithm SHA256).Hash -ne 'e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f') { exit 1 }" || goto failed
tar.exe -xf "%STUDIO_ARCHIVE%" -C "%SCRATCH%" || goto failed
move "%SCRATCH%\%BUNDLE%" ".runtime\%BUNDLE%" >nul || goto failed
del "%STUDIO_ARCHIVE%"
rmdir "%SCRATCH%"
:launch
"%STUDIO_NODE%" "%~dp0launch.mjs" %*
if errorlevel 1 goto failed
exit /b 0

:candidate
if not exist "%~1" exit /b 0
if not exist "%~dp1node_modules\npm\bin\npm-cli.js" exit /b 0
"%~1" -e "process.exit(Number(process.versions.node.split('.')[0]) < 24 ? 1 : 0)"
if not errorlevel 1 set "STUDIO_NODE=%~1"
exit /b 0

:failed
echo Studio could not start. See README.md for setup.
if "%~1"=="" pause
exit /b 1
