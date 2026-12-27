@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js from https://nodejs.org/
  pause
  exit /b 1
)
echo Starting Pikafish Xiangqi Local Edition...
echo Opening http://localhost:4173/
start "" http://localhost:4173/
node server.mjs
pause
