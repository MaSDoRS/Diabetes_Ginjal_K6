@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo Melatih model deteksi ulkus (bisa 1-1,5 jam di CPU)...
python -I training\cek_duplikat.py || goto gagal
python -I training\train.py || goto gagal
python -I training\build_js_model.py || goto gagal
node training\parity_test.js
echo.
echo SELESAI. Model baru ada di assets\model\
pause
exit /b 0
:gagal
echo Training gagal. Pastikan Python + tensorflow, pillow, numpy, scikit-learn terpasang.
pause
exit /b 1
