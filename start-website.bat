@echo off
cd /d "%~dp0"
echo Starting Bitter ^& Better backend...
echo.
echo Keep this window open while using the website.
echo Website URL: http://localhost:3000/in.html
echo.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:3000/in.html'"
node server.js
echo.
pause
