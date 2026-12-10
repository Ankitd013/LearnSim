@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer, then run this file again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 (
  echo LearnSim requires Node.js 22 or newer.
  pause
  exit /b 1
)
if not exist .env.local (
  copy .env.example .env.local >nul
  echo Created .env.local. Manual learning works now; the local judge demo also works without cloud services.
)
if not exist node_modules\express\package.json (
  call npm ci
  if errorlevel 1 (
    echo Dependency installation failed. Check the error above.
    pause
    exit /b 1
  )
)
echo Starting LearnSim. Open the localhost address printed below.
echo Press Ctrl+C to stop the server.
call npm run start:demo
if errorlevel 1 pause
endlocal
