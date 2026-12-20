@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 or newer from https://nodejs.org/ & pause & exit /b 1)
set /p workers=Worker count (Enter = half of available CPU threads): 
node tests\generate-local.cjs 10000 %workers%
pause
