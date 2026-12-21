@echo off
setlocal
chcp 65001 >nul
title CekKaki.my.id - Server Lokal
cd /d "%~dp0"

echo.
echo   Menyiapkan CekKaki.my.id ...
echo.

where node >nul 2>nul
if %errorlevel%==0 goto USE_NODE

where python >nul 2>nul
if %errorlevel%==0 goto USE_PYTHON

where py >nul 2>nul
if %errorlevel%==0 goto USE_PY

goto USE_FILE

:USE_NODE
node "%~dp0server.js"
goto END

:USE_PYTHON
echo   Node.js tidak ditemukan, memakai Python.
echo   Buka: http://localhost:8417   (tutup jendela ini untuk berhenti)
start "" "http://localhost:8417"
python -m http.server 8417 --bind 127.0.0.1
goto END

:USE_PY
echo   Node.js tidak ditemukan, memakai Python.
echo   Buka: http://localhost:8417   (tutup jendela ini untuk berhenti)
start "" "http://localhost:8417"
py -m http.server 8417 --bind 127.0.0.1
goto END

:USE_FILE
echo   Node.js / Python tidak ditemukan.
echo   Membuka index.html langsung di browser ...
start "" "%~dp0index.html"

:END
echo.
pause
endlocal
