@echo off
setlocal
set "EAS_NO_VCS=1"
set "EAS_PROJECT_ROOT=%~dp0"
if "%EAS_PROJECT_ROOT:~-1%"=="\" set "EAS_PROJECT_ROOT=%EAS_PROJECT_ROOT:~0,-1%"
call npx eas-cli build --platform android --profile preview
exit /b %ERRORLEVEL%
