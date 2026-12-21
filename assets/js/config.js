/*
 * ============================================================
 *  KONFIGURASI CekKaki.my.id
 *  Ubah nilai di bawah ini tanpa perlu menyentuh kode lain.
 * ============================================================
 */
window.CEKKAKI_CONFIG = {
  /* URL publik web setelah di-deploy (misal: https://cekkaki.vercel.app).
     Dipakai pada pesan WhatsApp & tombol bagikan. Kode QR poster dibuat terpisah:
     python alat/buat_poster.py --url <alamat ini>.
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

  /* Akun media sosial tim (opsional). */
  social: {
    tiktok: '',
    instagram: '',
    youtube: ''
  }
};
