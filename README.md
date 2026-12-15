# CekKaki.id — Web Skrining Kaki & Ginjal Diabetik

Web-app ringan (mobile-first, ramah lansia, tanpa login) sesuai **Dokumen Spesifikasi v1.0** dan **Flowchart Logika Sistem**.
Tanpa dependensi: tidak perlu `npm install`.

## Cara Menjalankan
**Klik 2x `run.bat`** → browser terbuka otomatis di `http://localhost:8417`.
- Butuh **Node.js** (sudah terpasang). Jika tidak ada, otomatis memakai Python; jika tidak ada juga, membuka `index.html` langsung.
- Jendela hitam menampilkan alamat **untuk dibuka dari HP** (Wi-Fi yang sama) — berguna untuk uji coba ke orang tua/keluarga.
- Untuk berhenti: tutup jendela hitam (atau Ctrl + C).

## Fitur
| Halaman | Rute | Isi |
|---|---|---|
| Beranda | `#/` | Hero, pilih peran (Pasien/Keluarga/Kader), disclaimer, 4 kartu modul A–D, checklist harian (reset tiap hari), matriks 6 SLR |
| Cek Kaki | `#/cek-kaki` | Wizard 3 langkah (Data Dasar → Ipswich Touch Test 6 titik → Inspeksi Visual) + hasil IWGDF 4 kategori |
| Cek Foto Kaki (AI) | `#/foto-kaki` | Kamera / unggah foto → kesimpulan **Normal / Ulkus–Biasa / Ulkus–Parah**, kotak bernomor di area yang dicurigai, peta panas, nilai keyakinan, saran tindakan |
| Proses & Validasi | `#/foto-kaki/proses` | Pipeline teknis tahap demi tahap (pra-pemrosesan → segmentasi → fitur CNN → sliding window → CAM → fitur warna → keputusan) + metrik training & validasi |
| Cek Ginjal | `#/cek-ginjal` | 5 parameter (HbA1c, tensi, lama DM, proteinuria, eGFR/UACR) + hasil DKD |
| Edukasi & Video | `#/edukasi/...` | 5 tab: Tanda Luka Awal, Cara Cek Kaki, Alas Kaki & Peta Tekanan interaktif, Ginjal, Galeri 5 Video |
| Darurat | `#/darurat` | Google Maps Puskesmas/RS, telepon 119, kirim ringkasan ke WhatsApp, panduan 5 langkah foto kaki |
| Ringkasan | `#/hasil` | Kartu ringkasan, Unduh PDF/Cetak, kirim WA, bagikan link, mini-survei 3 pertanyaan, riwayat |

Fitur umum: tombol **A- / A+** (hingga 125%), navigasi bawah 5 tab di HP, semua data hanya di `localStorage` browser.

## Logika Skrining Kaki
- **Darurat**: luka terbuka ATAU nanah/bau/bengkak merah panas.
- **Tinggi (IWGDF 2–3)**: riwayat luka/amputasi, ATAU lepuh, ATAU deformitas, ATAU (mati rasa + kalus).
- **Sedang (IWGDF 1)**: mati rasa (IpTT ≥2 dari 6 titik tidak terasa / sering kebas) ATAU kalus/fisura ATAU kemerahan.
- **Rendah (IWGDF 0)**: selain di atas.

## Model Deteksi Ulkus dari Foto
- Dilatih dari folder `dataset ulkus/DFU` (patch 224×224 Normal vs Ulkus) mengikuti 3 paper rujukan:
  pra-latih satu domain (Alzubaidi 2020, di sini self-supervised tebak-rotasi pada folder *Transfer-Learning images*),
  CNN hibrida blok paralel + residual + GAP (Alzubaidi 2022 / DFU_QUTNet), augmentasi rotasi/flip/kecerahan/kontras.
- **Pencegahan kebocoran data**: gambar yang identik/mirip dengan folder `TestSet` dikeluarkan (`training/cek_duplikat.py`),
  duplikat file "- Copy" dibuang, validasi silang 5-fold berkelompok. TestSet tidak pernah dipakai untuk training.
- Inferensi berjalan **di browser** (JavaScript murni, `assets/js/ulkus.js`) — foto tidak dikirim ke server, tetap jalan offline.
- Kategori *Biasa/Parah* = aturan luas lesi & warna jaringan (dataset tidak punya label keparahan) — belum divalidasi klinis.

**Melatih ulang**: klik 2x `training/latih_model.bat` (± 1–1,5 jam di CPU). Hasil: `assets/model/ulkus-model.js` & `metrics.js`.
Uji kesamaan hasil JS vs Keras: `node training/parity_test.js`.

## Konfigurasi (`assets/js/config.js`)
- `videoUrls`: isi 5 link video (YouTube/Shorts diputar di web; TikTok/IG dibuka di aplikasinya).
- `analytics`: ID Google Analytics 4 atau Umami. Pakai `?utm_source=qr` / `tiktok` / `whatsapp` di link untuk melacak sumber trafik.
- `surveyWebhook`: URL Google Apps Script untuk mengirim survei ke Google Sheets. Contoh Apps Script (Deploy → Web app → akses "Anyone"):
  ```js
  function doPost(e) {
    var d = JSON.parse(e.postData.contents);
    SpreadsheetApp.getActiveSheet().appendRow([d.timestamp, d.kemudahan, d.pemahaman, d.saran, d.peran, d.risiko_kaki, d.risiko_ginjal]);
    return ContentService.createTextOutput('ok');
  }
  ```
- `siteUrl`: alamat publik setelah deploy (dipakai di pesan WA).

## Deploy (Gratis)
Unggah folder ini ke GitHub lalu hubungkan ke **Vercel** atau **Netlify** (tanpa build command, output directory = root).

> CekKaki.id adalah alat bantu edukasi dan skrining awal mandiri, BUKAN alat diagnosis medis.
