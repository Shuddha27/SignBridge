@echo off
setlocal enabledelayedexpansion

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "FRONTEND_DIR=%ROOT_DIR%\frontend"
set "MODEL_DIR=%BACKEND_DIR%\models"
set "TASK_FILE=%MODEL_DIR%\hand_landmarker.task"
set "TASK_URL=https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"

echo === SignBridge One-Time Setup ===

set "PYTHON_CMD="
py -3.11 -c "import sys" >nul 2>nul && set "PYTHON_CMD=py -3.11"
if not defined PYTHON_CMD (
  py -3 -c "import sys" >nul 2>nul && set "PYTHON_CMD=py -3"
)
if not defined PYTHON_CMD (
  python -c "import sys" >nul 2>nul && set "PYTHON_CMD=python"
)
if not defined PYTHON_CMD (
  echo ERROR: Python 3.11 ^(64-bit^) is not installed ^(only the Microsoft Store stub or no Python was found^).
  echo Install Python 3.11 from https://www.python.org/downloads/ or run: winget install Python.Python.3.11
  exit /b 1
)

for /f "delims=" %%V in ('%PYTHON_CMD% --version') do echo Using %%V

cd /d "%BACKEND_DIR%"
if not exist ".venv\Scripts\python.exe" (
  %PYTHON_CMD% -m venv .venv
  if errorlevel 1 exit /b 1
)

call ".venv\Scripts\activate.bat"
python -m pip install --upgrade pip
pip install -r requirements.txt
if errorlevel 1 exit /b 1

if not exist "%MODEL_DIR%" mkdir "%MODEL_DIR%"
if not exist "%TASK_FILE%" (
  echo Downloading hand_landmarker.task...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri '%TASK_URL%' -OutFile '%TASK_FILE%'"
  if errorlevel 1 exit /b 1
)

for %%A in ("%TASK_FILE%") do set "TASK_SIZE=%%~zA"
if !TASK_SIZE! LSS 1000000 (
  echo ERROR: hand_landmarker.task looks invalid ^(!TASK_SIZE! bytes^).
  exit /b 1
)
certutil -hashfile "%TASK_FILE%" SHA256

if not exist "%MODEL_DIR%\bundles\v0.2.0\model.pkl" (
  echo NOTE: No trained model bundle at %MODEL_DIR%\bundles\v0.2.0\model.pkl.
  echo Download INCLUDE category ZIPs ^(Zenodo 4010759^) into backend\data\include_cache\,
  echo then run: python tools\collect.py ^&^& python tools\train.py
)

cd /d "%FRONTEND_DIR%"
if not exist "node_modules" (
  call npm install
  if errorlevel 1 exit /b 1
)

echo === Setup complete! Run run.bat to start SignBridge. ===
