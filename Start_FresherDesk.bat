@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install a current Node.js LTS version, then reopen this file.
  pause
  exit /b 1
)
if not exist node_modules\nodemailer (
  echo Installing the project dependencies. Internet is needed the first time.
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo Installation failed. Check internet and Node.js, then try again.
    pause
    exit /b 1
  )
)
if not exist dist\index.html (
  call npm run build
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)
echo Open http://127.0.0.1:4173 in your browser. Keep this window open.
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:4173"
node server.mjs
pause
