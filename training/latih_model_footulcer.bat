@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo ============================================================
echo  Melatih ulang model dengan data tambahan FootUlcer
echo  Syarat: folder "dataset ulkus\DFU" dan "dataset ulkus\FootUlcer" sudah ada
echo  Paket Python: tensorflow, pillow, numpy, scikit-learn, scipy, opencv-python
echo  Lama: sekitar 2-3 jam di CPU. Untuk uji cepat: tambahkan --quick pada baris train.py
echo ============================================================
echo.
echo [1/5] Cek duplikat dan kebocoran TestSet...
python -I training\cek_duplikat.py || goto gagal
echo [2/5] Petakan asal potongan (SIFT, 1-2 menit)...
python -I training\petakan_patch.py || goto gagal
echo [3/5] Ubah foto utuh FootUlcer menjadi potongan latih...
python -I training\tambah_footulcer.py || goto gagal
echo [4/5] Latih model (validasi silang 5 lipatan + uji eksternal)...
python -I training\train.py --footulcer || goto gagal
echo [5/5] Bungkus model untuk browser...
python -I training\build_js_model.py || goto gagal
node training\parity_test.js
echo.
echo SELESAI. Model baru ada di assets\model\  - cek angka di assets\model\metrics.json
pause
exit /b 0
:gagal
echo.
echo Ada langkah yang gagal. Baca pesan error di atas.
pause
exit /b 1
