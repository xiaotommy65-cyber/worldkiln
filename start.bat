@echo off
chcp 65001 >nul
cd /d "%~dp0"
title WORLDKILN
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js is not installed. Please install the LTS version, then run this file again.
  echo   https://nodejs.org
  start "" https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules\esbuild (
  echo   First run: installing build tools...
  call npm ci --omit=dev
)
node tools/play.mjs %*
pause
