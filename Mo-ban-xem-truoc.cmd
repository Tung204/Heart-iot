@echo off
cd /d "%~dp0"
node ".data\open-heart-iot-preview.cjs"
if errorlevel 1 (
  pause
  exit /b 1
)
if /i "%~1"=="--no-browser" exit /b 0
start "" "http://localhost:5173/"
