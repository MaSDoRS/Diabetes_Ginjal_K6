/*
 * ============================================================
 *  KONFIGURASI CekKaki.id
 *  Ubah nilai di bawah ini tanpa perlu menyentuh kode lain.
 * ============================================================
 */
window.CEKKAKI_CONFIG = {
  /* URL publik web setelah di-deploy (misal: https://cekkaki.vercel.app).
     Dipakai pada pesan WhatsApp & tombol bagikan.
     Biarkan kosong untuk memakai alamat yang sedang dibuka. */
  siteUrl: '',

  /* Analitik ringan (opsional). Isi salah satu. Kosong = tidak aktif. */
  analytics: {
    ga4Id: '',            // contoh: 'G-XXXXXXXXXX'
    umamiSrc: '',         // contoh: 'https://cloud.umami.is/script.js'
    umamiWebsiteId: ''    // contoh: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'
  },

  /* URL Web App Google Apps Script / webhook untuk menerima hasil survei
     (lihat README.md). Kosong = survei hanya disimpan di browser. */
  surveyWebhook: '',

  /* Tautan 5 video pendek (urutan sama dengan daftar video di Edukasi).
     Mendukung YouTube / YouTube Shorts (diputar langsung di web),
     TikTok & Instagram Reels (dibuka di aplikasinya). Kosong = "Segera tayang". */
  videoUrls: ['', '', '', '', ''],

  /* Akun media sosial tim (opsional). */
  social: {
    tiktok: '',
    instagram: '',
    youtube: ''
  }
};
