@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d D:\hus\Nour01-Workspace\web\nour01ui

set SUPERVISOR_LOG=tmp-iconify\runner-logs\prod-run-2026-04-21\supervisor.log
set CHAIN_BAT=D:\hus\Nour01-Workspace\web\nour01ui\run-iconify-production-chain-2026-04-21.bat

mkdir tmp-iconify\runner-logs\prod-run-2026-04-21 2>nul

call :log ============================================================
call :log Supervisor started.
call :log Working directory: %CD%
call :log Chain script: %CHAIN_BAT%

:main_loop
call :has_internet
if errorlevel 1 (
  call :log No local internet connectivity detected. Waiting 60 seconds before retry.
  timeout /t 60 /nobreak >nul
  goto main_loop
)

call :log Local internet connectivity detected. Starting chain script.
call "%CHAIN_BAT%"
set CHAIN_EXIT=%ERRORLEVEL%

if "%CHAIN_EXIT%"=="0" (
  call :log Chain completed successfully. Supervisor exiting with code 0.
  exit /b 0
)

call :has_internet
if errorlevel 1 (
  call :log Chain failed with exit code %CHAIN_EXIT%, but local internet is currently unavailable. Waiting 60 seconds before retry.
  timeout /t 60 /nobreak >nul
  goto main_loop
)

call :log Chain failed with exit code %CHAIN_EXIT% while local internet is available.
call :log Supervisor will stop here to avoid blind retries against Cloudflare or non-network failures.
exit /b %CHAIN_EXIT%

:has_internet
ping -n 1 1.1.1.1 >nul 2>nul
if "%ERRORLEVEL%"=="0" exit /b 0
ping -n 1 8.8.8.8 >nul 2>nul
if "%ERRORLEVEL%"=="0" exit /b 0
exit /b 1

:log
echo [%DATE% %TIME%] %*>> "%SUPERVISOR_LOG%"
echo [%DATE% %TIME%] %*
exit /b 0
