@echo off
rem Makes the Agent Office app, puts it on your desktop and starts it.
cd /d "%~dp0app"
where node >nul 2>nul || (
  echo You need Node.js for this step. Get it from https://nodejs.org and try again.
  pause
  exit /b 1
)
echo Making the app. The first time takes a few minutes.
call npm install --no-fund --no-audit || goto problem
call npm run build || goto problem
start "" "dist\Agent Office-win32-x64\Agent Office.exe" --shortcut
exit /b 0

:problem
echo.
echo Something went wrong. The lines above say what.
pause
exit /b 1
