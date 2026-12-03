@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo BTS 기사 화면을 실행합니다.
echo 실행 후 브라우저에서 http://127.0.0.1:8004/#press 를 여세요.
echo 이 창을 닫으면 서버도 종료됩니다. 화면을 보는 동안 창을 열어 두세요.
if not exist ".venv\Scripts\python.exe" (
  echo Python 가상환경이 없습니다. 프로젝트 설치 상태를 확인해 주세요.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m uvicorn server.main:app --host 127.0.0.1 --port 8004
pause
