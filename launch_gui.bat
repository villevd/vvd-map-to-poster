@echo off
REM Open the 3D city maps GUI in your browser (Ctrl+C in this window to stop it).
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ensure_env.ps1"
if errorlevel 1 (
  pause
  exit /b 1
)
set PY=.venv\Scripts\python.exe
%PY% -m map3d.gui %*
pause
