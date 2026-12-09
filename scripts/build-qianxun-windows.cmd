@echo off
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0build-qianxun-windows.ps1"
exit /b %ERRORLEVEL%
