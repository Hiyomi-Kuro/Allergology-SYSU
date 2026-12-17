@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

set "PORT=8090"
if not "%HOS_PORT%"=="" set "PORT=%HOS_PORT%"
set "PIDFILE=%~dp0.server.pid"
set "FOUND=0"

if exist "%PIDFILE%" (
    set /p SRVPID=<"%PIDFILE%"
    taskkill /PID !SRVPID! /T /F >nul 2>&1
    if not errorlevel 1 (
        echo Server stopped ^(PID !SRVPID!^).
        set "FOUND=1"
    )
    del /q "%PIDFILE%" >nul 2>&1
)

for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":%PORT% .*LISTENING"') do (
    taskkill /PID %%P /T /F >nul 2>&1
    if not errorlevel 1 (
        echo Server stopped ^(PID %%P^).
        set "FOUND=1"
    )
)

if "%FOUND%"=="0" echo No running server was found on port %PORT%.
endlocal
