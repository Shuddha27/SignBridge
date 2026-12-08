@echo off
setlocal

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

echo Stopping any previous SignBridge processes on ports 8000 / 5174...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5174,8000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"

echo Starting SignBridge backend ^(http://127.0.0.1:8000^) and frontend ^(http://127.0.0.1:5174^)...

if exist "%ROOT_DIR%\backend\.venv\Scripts\uvicorn.exe" (
  start "SignBridge Backend" /D "%ROOT_DIR%\backend" cmd /k ".venv\Scripts\uvicorn.exe app:app --host 127.0.0.1 --port 8000"
) else (
  echo WARNING: backend\.venv not found. Run setup.bat first for OpenCV + MediaPipe backend.
)

start "SignBridge Frontend" /D "%ROOT_DIR%\frontend" cmd /k "npm run dev"

echo SignBridge launched. Open http://127.0.0.1:5174/ in your browser.
