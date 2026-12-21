# CekKaki.my.id — Kenali & Cegah Luka Kaki Diabetik

Web-app ringan (ramah lansia, tanpa login) untuk **edukasi kaki diabetik**, **cek tanda bahaya kaki**,
**pertolongan pertama luka**, dan **arah ke faskes terdekat**. Isi mengacu pada pedoman resmi:
IWGDF 2023, Konsensus PERKENI 2021, dan Kemenkes RI (PNPK DM Tipe 2, Ayo Sehat).
Tanpa dependensi: tidak perlu `npm install`.

## Cara Menjalankan
**Klik 2x `run.bat`** → browser terbuka otomatis di `http://localhost:8417`.
- Butuh **Node.js**. Jika tidak ada, otomatis memakai Python; jika tidak ada juga, membuka `index.html` langsung.
- Jendela hitam menampilkan alamat **untuk dibuka dari HP** (Wi-Fi yang sama).
- Untuk berhenti: tutup jendela hitam (atau Ctrl + C).

## Menu (4 item)
| Menu | Rute | Isi |
|---|---|---|
| Beranda | `#/` | Edukasi singkat: diabetes, neuropati diabetik, ulkus kaki diabetik → tombol **Cek Kaki Sekarang** |
| Cek Kaki | `#/cek-kaki` | 3 langkah: Tanda bahaya → Kondisi kaki (+ tes sentuh IpTT opsional) → Foto (opsional) → hasil warna |
| Perawatan | `#/perawatan/<luka\|tanda\|harian\|alas-kaki\|video>` | Cara menutup luka (bergambar), tanda bahaya (foto asli), perawatan harian & checklist, alas kaki, video |
| Faskes & Darurat | `#/darurat` | Cari Puskesmas/RS/IGD terdekat (Google Maps), telepon 119, kirim ringkasan ke WhatsApp |

Di footer: **Ringkasan hasil** (`#/hasil`, cetak/PDF, WA, survei), **Tentang model** (`#/tentang-model`,
proses & validasi model foto), dan **Poster & QR** (`assets/poster/`). Rute lama (`#/foto-kaki`, `#/edukasi/...`,
`#/cek-ginjal`) otomatis dialihkan.

## Aturan Triase
Jawaban gejala **selalu** menentukan hasil; foto tidak pernah menurunkan tingkat.
| Warna | Kapan | Tindakan |
|---|---|---|
| **MERAH** | Ada tanda bahaya: nanah/bau, merah-bengkak-panas meluas, kulit menghitam, demam | Ke IGD sekarang / telepon 119 |
| **ORANYE** | Ada **luka terbuka apa pun** | Ke Puskesmas/RS dalam 24 jam + pertolongan pertama |
| **KUNING** | Sering kebas, IpTT ≥2 dari 6 titik tidak terasa, riwayat luka/amputasi, atau temuan kulit (kalus, retak, lepuh, kemerahan, perubahan bentuk) | Periksakan dalam 1 minggu |
| **HIJAU** | Tidak ada di atas | Rawat kaki harian, kontrol rutin |

Jika foto menunjukkan dugaan luka tetapi pengguna menjawab "tidak ada luka", muncul kartu konfirmasi
("Ya, memang ada luka" → ORANYE). Foto yang buram/gelap/terlalu terang dinyatakan **"Foto kurang jelas"** tanpa kesimpulan.

## Model Deteksi Ulkus dari Foto
- Dilatih dari folder `dataset ulkus/DFU` (patch 224×224 Normal vs Ulkus) mengikuti 3 paper rujukan metode
  (Alzubaidi dkk. 2020, 2022): pra-latih satu domain, CNN hibrida blok paralel + residual + GAP, augmentasi.
- **Pencegahan kebocoran data**: gambar yang identik/mirip dengan folder `TestSet` dikeluarkan (`training/cek_duplikat.py`),
  validasi dikelompokkan per foto asal. **TestSet tidak pernah dipakai untuk training maupun pemilihan model.**
- Inferensi berjalan **di browser** (`assets/js/ulkus.js`) — foto tidak dikirim ke server, tetap jalan offline.
- Hasil foto hanya pendukung, belum divalidasi klinis.

**Melatih ulang**: klik 2x `training/latih_model.bat`. Hasil: `assets/model/ulkus-model.js` & `metrics.js`.

## Foto, Video, dan Poster
- **Foto asli** (Wikimedia Commons, lisensi terbuka CC BY / CC BY-SA / domain publik) ada di `assets/img/foto/`;
  daftar penulis & lisensi di `assets/img/foto/KREDIT.md` dan ditampilkan di bawah setiap foto.
  Foto luka yang sensitif diburamkan sampai diketuk.
- **Video**: embed YouTube dari kanal rumah sakit / tenaga kesehatan (daftar di `assets/js/data.js` → `videos`).
  Tim sebaiknya meninjau isinya secara berkala.
- **Poster A4 ber-QR** (3 buah) di `assets/poster/` (HTML, PDF, PNG). QR default mengarah ke
  `https://masdors.github.io/Diabetes_Ginjal_K6/` — aktifkan GitHub Pages (Settings → Pages → branch `main`, folder root)
  atau buat ulang dengan alamat sendiri: klik 2x `alat/buat_poster.bat`, atau
  ```
  python alat/buat_poster.py --url https://alamat-anda/
  node alat/render_poster.js
  ```
  (butuh `pip install segno` dan Chrome/Edge).

## Konfigurasi (`assets/js/config.js`)
- `siteUrl`: alamat publik setelah deploy (dipakai di pesan WA & tombol bagikan).
- `analytics`: ID Google Analytics 4 atau Umami. Pakai `?utm_source=qr` / `whatsapp` untuk melacak sumber trafik.
- `surveyWebhook`: URL Google Apps Script untuk mengirim survei ke Google Sheets. Contoh (Deploy → Web app → akses "Anyone"):
  ```js
  function doPost(e) {
    var d = JSON.parse(e.postData.contents);
    SpreadsheetApp.getActiveSheet().appendRow([d.timestamp, d.kemudahan, d.pemahaman, d.saran, d.peran, d.hasil]);
    return ContentService.createTextOutput('ok');
  }
  ```

## Deploy (Gratis)
GitHub Pages, Vercel, atau Netlify — tanpa build command, folder root.

> CekKaki.my.id adalah alat bantu edukasi dan skrining awal mandiri, BUKAN alat diagnosis medis.
> Bila ragu, segera ke fasilitas kesehatan. Darurat: **119**.
