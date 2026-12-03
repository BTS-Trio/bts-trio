@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0.venv\Scripts\python.exe" goto missing_python
set "PREVIEW_PORT=8004"
if not "%~1"=="" set "PREVIEW_PORT=%~1"
"%~dp0.venv\Scripts\python.exe" -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:%PREVIEW_PORT%/api/news',timeout=1)" >nul 2>&1
if not errorlevel 1 goto already_running
echo BTS news preview: http://127.0.0.1:%PREVIEW_PORT%/#press
echo Keep this terminal open while viewing the website.
"%~dp0.venv\Scripts\python.exe" -m uvicorn server.main:app --host 127.0.0.1 --port %PREVIEW_PORT%
pause
exit /b
:already_running
echo Server is already running: http://127.0.0.1:%PREVIEW_PORT%/#press
exit /b 0
:missing_python
echo Project Python environment was not found.
pause
exit /b 1
