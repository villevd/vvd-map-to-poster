@echo off
REM Wallpaper maker: one map across all your screens, set as the desktop background.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ensure_env.ps1"
if errorlevel 1 (
  pause
  exit /b 1
)
start "" .venv\Scripts\pythonw.exe -m wallpaper
