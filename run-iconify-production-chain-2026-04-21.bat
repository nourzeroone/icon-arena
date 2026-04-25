@echo off
setlocal

cd /d D:\hus\Nour01-Workspace\web\nour01ui

set INIT_FLAG=tmp-iconify\state-backups\prod-run-2026-04-21\.initialized

echo [1/4] Preparing log and backup folders...
mkdir tmp-iconify\runner-logs\prod-run-2026-04-21 2>nul
mkdir tmp-iconify\state-backups\prod-run-2026-04-21 2>nul

if not exist "%INIT_FLAG%" (
  echo [2/4] First-run initialization: backing up current execution state files...
  if exist db\iconify\table-batches\iconify-001\execution-state.json copy /y db\iconify\table-batches\iconify-001\execution-state.json tmp-iconify\state-backups\prod-run-2026-04-21\iconify-001.execution-state.json >nul
  if exist db\iconify\table-batches\iconify-002\execution-state.json copy /y db\iconify\table-batches\iconify-002\execution-state.json tmp-iconify\state-backups\prod-run-2026-04-21\iconify-002.execution-state.json >nul
  if exist db\iconify\table-batches\iconify-003\execution-state.json copy /y db\iconify\table-batches\iconify-003\execution-state.json tmp-iconify\state-backups\prod-run-2026-04-21\iconify-003.execution-state.json >nul
  if exist db\iconify\table-batches\iconify-004\execution-state.json copy /y db\iconify\table-batches\iconify-004\execution-state.json tmp-iconify\state-backups\prod-run-2026-04-21\iconify-004.execution-state.json >nul
  if exist db\iconify\table-batches\iconify-005\execution-state.json copy /y db\iconify\table-batches\iconify-005\execution-state.json tmp-iconify\state-backups\prod-run-2026-04-21\iconify-005.execution-state.json >nul
  if exist db\iconify\table-batches\iconify-006\execution-state.json copy /y db\iconify\table-batches\iconify-006\execution-state.json tmp-iconify\state-backups\prod-run-2026-04-21\iconify-006.execution-state.json >nul

  echo [3/4] First-run initialization: resetting stale execution state for iconify-003 through iconify-006...
  if exist db\iconify\table-batches\iconify-003\execution-state.json del /f /q db\iconify\table-batches\iconify-003\execution-state.json
  if exist db\iconify\table-batches\iconify-004\execution-state.json del /f /q db\iconify\table-batches\iconify-004\execution-state.json
  if exist db\iconify\table-batches\iconify-005\execution-state.json del /f /q db\iconify\table-batches\iconify-005\execution-state.json
  if exist db\iconify\table-batches\iconify-006\execution-state.json del /f /q db\iconify\table-batches\iconify-006\execution-state.json

  > "%INIT_FLAG%" echo initialized=%DATE% %TIME%
) else (
  echo [2/4] Initialization already completed in a previous run. Skipping backup/reset.
  echo [3/4] Existing execution-state files will be resumed as-is.
)

echo [4/4] Starting production replay chain...
echo iconify-001 is intentionally skipped because it is already complete on production.
echo Replay order: iconify-002, iconify-003, iconify-004, iconify-005, iconify-006

node scripts\run_iconify_table_plan.js iconify-002 --db icon-arena-db >> tmp-iconify\runner-logs\prod-run-2026-04-21\iconify-002.log 2>&1 && ^
node scripts\run_iconify_table_plan.js iconify-003 --db icon-arena-db >> tmp-iconify\runner-logs\prod-run-2026-04-21\iconify-003.log 2>&1 && ^
node scripts\run_iconify_table_plan.js iconify-004 --db icon-arena-db >> tmp-iconify\runner-logs\prod-run-2026-04-21\iconify-004.log 2>&1 && ^
node scripts\run_iconify_table_plan.js iconify-005 --db icon-arena-db >> tmp-iconify\runner-logs\prod-run-2026-04-21\iconify-005.log 2>&1 && ^
node scripts\run_iconify_table_plan.js iconify-006 --db icon-arena-db >> tmp-iconify\runner-logs\prod-run-2026-04-21\iconify-006.log 2>&1

set EXIT_CODE=%ERRORLEVEL%
echo Replay chain finished with exit code %EXIT_CODE%.
exit /b %EXIT_CODE%
