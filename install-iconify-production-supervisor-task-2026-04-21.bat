@echo off
setlocal

set TASK_NAME=IconifyProductionSupervisor2026-04-21
set TASK_CMD=cmd.exe /c "D:\hus\Nour01-Workspace\web\nour01ui\run-iconify-production-supervisor-2026-04-21.bat"

echo Creating or updating scheduled task: %TASK_NAME%

schtasks /create ^
  /tn "%TASK_NAME%" ^
  /sc onstart ^
  /ru "%USERNAME%" ^
  /rl highest ^
  /f ^
  /tr "%TASK_CMD%"

set EXIT_CODE=%ERRORLEVEL%
echo schtasks finished with exit code %EXIT_CODE%.
exit /b %EXIT_CODE%
