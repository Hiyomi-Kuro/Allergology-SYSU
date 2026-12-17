@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

set "PORT=8090"
if not "%HOS_PORT%"=="" set "PORT=%HOS_PORT%"
set "PIDFILE=%~dp0.server.pid"
set "LOGDIR=%~dp0state"

where node >nul 2>&1
if errorlevel 1 (
    echo Node.js was not found in PATH.
    exit /b 1
)

if not exist "%LOGDIR%" mkdir "%LOGDIR%"

rem Split archives are committed instead of the large videos. Extract any
rem missing media before the server starts (existing files are skipped).
set "EXTRACTOR="
where bz >nul 2>&1
if not errorlevel 1 set "EXTRACTOR=bz"
if not defined EXTRACTOR (
    where 7z >nul 2>&1
    if not errorlevel 1 set "EXTRACTOR=7z"
)
if defined EXTRACTOR (
    for /r "%CD%\mirror\filestore" %%Z in (*.zip) do (
        if not exist "%%~dpnZ.mp4" if not exist "%%~dpnZ.pdf" (
            echo Extracting %%~nxZ ...
            if /i "%EXTRACTOR%"=="bz" (
                bz x -y -aos -o:"%%~dpZ" "%%Z"
            ) else (
                7z x -y -aoa -o"%%~dpZ" "%%Z" >nul
            )
        )
    )
) else (
    echo Bandizip or 7-Zip was not found; course media will not be extracted.
)

if exist "%PIDFILE%" (
    set /p OLDPID=<"%PIDFILE%"
    tasklist /FI "PID eq !OLDPID!" 2>nul | findstr /C:"!OLDPID!" >nul
    if not errorlevel 1 (
        echo Server is already running ^(PID !OLDPID!^).
        echo Open http://127.0.0.1:%PORT%/hoshealth
        exit /b 0
    )
    del /q "%PIDFILE%" >nul 2>&1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$p = Start-Process -FilePath 'node' -ArgumentList 'server.js' -WorkingDirectory '%CD%' -WindowStyle Hidden -PassThru -RedirectStandardOutput '%LOGDIR%\server.out.log' -RedirectStandardError '%LOGDIR%\server.err.log'; Set-Content -LiteralPath '%PIDFILE%' -Value $p.Id -Encoding ascii; Write-Output ('Server started, PID ' + $p.Id)"
if errorlevel 1 exit /b 1

echo Open http://127.0.0.1:%PORT%/hoshealth
endlocal
