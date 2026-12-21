@echo off
REM Membuat ulang 3 poster CekKaki.my.id (HTML + QR + PDF + PNG)
REM Ganti alamat QR: buat_poster.bat https://alamat-web-anda/
cd /d "%~dp0.."
if "%~1"=="" (python alat\buat_poster.py) else (python alat\buat_poster.py --url %1)
if errorlevel 1 goto :gagal
node alat\render_poster.js
if errorlevel 1 goto :gagal
echo.
echo Poster selesai: assets\poster\
pause
exit /b 0
:gagal
echo Gagal. Pastikan Python (pip install segno) dan Node.js terpasang.
pause
exit /b 1
