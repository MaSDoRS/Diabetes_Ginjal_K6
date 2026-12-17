/*
 * ============================================================
 *  KONTEN CekKaki.id — fokus: luka (ulkus) kaki diabetik
 *  Rujukan: IWGDF Guidelines 2023, PERKENI 2021, Kemenkes RI
 *  (PNPK Tata Laksana DM Tipe 2 Dewasa, KMK HK.01.07/MENKES/603/2020).
 * ============================================================
 */
window.CEKKAKI_DATA = {
  roles: [
    { id: 'pasien', label: 'Kaki saya sendiri', icon: 'user' },
    { id: 'keluarga', label: 'Kaki keluarga / pasien', icon: 'users' }
  ],

  /* ---------------- CEK KAKI: LANGKAH 1 (TANDA BAHAYA & LUKA) ---------------- */
  /* Satu jawaban "Ya" di daftar ini = MERAH (IGD sekarang). */
  dangerQuestions: [
    { id: 'nanah', q: 'Ada nanah, cairan keruh, atau bau busuk dari luka atau kaki?', photo: 'infeksi' },
    { id: 'merahPanas', q: 'Kaki bengkak, merah, dan terasa panas — atau kemerahannya makin meluas?', photo: 'selulitis' },
    { id: 'hitam', q: 'Ada kulit atau jari kaki yang berubah hitam / kebiruan?', photo: 'gangren' },
    { id: 'demam', q: 'Demam, menggigil, atau badan lemas sekali disertai masalah di kaki?' }
  ],
  /* "Ya" = minimal ORANYE (ke faskes ≤ 24 jam). */
  woundQuestion: { id: 'luka', q: 'Ada luka terbuka di kaki — lecet, borok, luka bolong, atau lepuh yang sudah pecah — sekecil apa pun?', photo: 'ulkus' },

  /* ---------------- CEK KAKI: LANGKAH 2 (KONDISI KAKI) ---------------- */
  riskQuestions: [
    { id: 'kebas', q: 'Apakah kaki sering kesemutan, baal (mati rasa), atau seperti terbakar / tertusuk jarum?',
      options: [['sering', 'Ya, sering'], ['kadang', 'Kadang-kadang'], ['tidak', 'Tidak']] },
    { id: 'riwayat', q: 'Pernah punya luka kaki diabetes yang sulit sembuh, atau pernah diamputasi (jari/kaki)?',
      options: [['ya', 'Ya, pernah'], ['tidak', 'Tidak pernah']] }
  ],
  skinItems: [
    { id: 'kalus', title: 'Kapalan tebal (kalus)', desc: 'Kulit mengeras & menebal di telapak, tumit, atau bawah jari.', photo: 'kalus' },
    { id: 'retak', title: 'Kulit kering / pecah-pecah', desc: 'Retakan di tumit atau telapak, kadang sampai berdarah.', photo: 'retak' },
    { id: 'lepuh', title: 'Lepuh (belum pecah)', desc: 'Gelembung berisi cairan karena gesekan alas kaki.', photo: 'lepuh' },
    { id: 'merah', title: 'Kemerahan menetap', desc: 'Bercak merah yang tidak hilang 15 menit setelah alas kaki dilepas.', photo: 'kemerahan' },
    { id: 'bentuk', title: 'Bentuk kaki berubah', desc: 'Jari menekuk/bengkok, tulang menonjol, atau telapak berubah bentuk.', photo: 'deformitas' },
    { id: 'normal', title: 'Tidak ada semua di atas', desc: 'Kulit kaki tampak baik.', photo: '' }
  ],

  ipttPoints: [
    { label: 'Ibu jari kanan' }, { label: 'Jari kelingking kanan' }, { label: 'Jari tengah kanan' },
    { label: 'Ibu jari kiri' }, { label: 'Jari kelingking kiri' }, { label: 'Jari tengah kiri' }
  ],
  ipttGuide: [
    'Orang yang diperiksa berbaring/duduk santai <strong>tanpa alas kaki dan kaus kaki</strong>, lalu menutup mata.',
    'Pendamping menyentuh <strong>ringan</strong> ujung jari kaki dengan ujung jari telunjuk selama 1–2 detik (<strong>jangan</strong> ditekan, dicubit, atau diketuk).',
    'Urutan 6 titik: ibu jari kanan → kelingking kanan → jari tengah kanan → ibu jari kiri → kelingking kiri → jari tengah kiri.',
    'Tanyakan <strong>"Terasa?"</strong> pada tiap sentuhan, lalu tandai titik yang <strong>TIDAK terasa</strong>.'
  ],

  /* ---------------- HASIL TRIASE ---------------- */
  /* tone dipetakan ke kelas warna CSS: darurat=merah, tinggi=oranye, sedang=kuning, rendah=hijau */
  triage: {
    merah: {
      tone: 'darurat', icon: 'alert-triangle', label: 'MERAH — DARURAT', when: 'Segera ke IGD sekarang',
      title: 'Ada tanda bahaya infeksi berat atau kematian jaringan. Segera ke IGD rumah sakit SEKARANG.',
      actions: [
        'Telepon <strong>119</strong> atau minta keluarga mengantar ke <strong>IGD rumah sakit terdekat sekarang juga</strong>. Jangan menunggu besok.',
        'Jangan menapak / berjalan dengan kaki yang sakit.',
        'Tutup luka dengan kasa steril kering selama perjalanan (lihat panduan di bawah).',
        'Bawa obat-obatan yang sedang diminum dan hasil cek gula darah terakhir.'
      ]
    },
    oranye: {
      tone: 'tinggi', icon: 'alert-circle', label: 'ORANYE — PERLU DIPERIKSA', when: 'Ke Puskesmas / RS dalam 24 jam',
      title: 'Ada luka terbuka di kaki. Periksakan ke Puskesmas atau rumah sakit paling lambat dalam 24 jam.',
      actions: [
        'Datang ke Puskesmas, klinik, atau rumah sakit <strong>hari ini atau paling lambat besok</strong>. Luka kaki diabetes bisa memburuk dalam hitungan hari.',
        'Tutup luka sesuai panduan pertolongan pertama di bawah.',
        'Kurangi berjalan dan jangan menapak pada bagian yang luka.',
        '<strong>Langsung ke IGD</strong> jika muncul nanah, bau, kemerahan meluas, kulit menghitam, atau demam.'
      ]
    },
    kuning: {
      tone: 'sedang', icon: 'alert-circle', label: 'KUNING — WASPADA', when: 'Periksakan kaki dalam 1 minggu',
      title: 'Belum ada luka, tetapi kaki berisiko terluka. Periksakan ke Puskesmas dalam 1 minggu.',
      actions: [
        'Periksakan kaki ke Puskesmas/dokter dalam <strong>1 minggu</strong>. Minta pemeriksaan saraf (monofilamen) dan saran alas kaki.',
        'Periksa kaki <strong>setiap hari</strong>: telapak, tumit, dan sela jari (pakai cermin atau minta bantuan keluarga).',
        'Selalu pakai alas kaki yang empuk dan longgar, <strong>juga di dalam rumah</strong>.',
        '<strong>Jangan</strong> memotong kapalan, memecahkan lepuh, atau merendam kaki di air panas.'
      ]
    },
    hijau: {
      tone: 'rendah', icon: 'check-circle', label: 'HIJAU — AMAN SAAT INI', when: 'Rawat kaki setiap hari',
      title: 'Tidak ditemukan luka maupun tanda risiko utama saat ini. Pertahankan!',
      actions: [
        'Tetap periksa kaki <strong>setiap hari</strong> sebelum tidur.',
        'Periksakan kaki ke Puskesmas minimal <strong>1 kali setahun</strong>.',
        'Jaga gula darah tetap terkontrol dan selalu pakai alas kaki yang nyaman.'
      ]
    }
  },

  /* ---------------- PERTOLONGAN PERTAMA MENUTUP LUKA ---------------- */
  firstAid: [
    { art: 'cuci', title: 'Cuci tangan', text: 'Cuci tangan dengan sabun dan air mengalir minimal 20 detik sebelum menyentuh luka.' },
    { art: 'bilas', title: 'Bilas luka', text: 'Bilas pelan dengan <strong>cairan infus NaCl 0,9%</strong> (beli di apotek) atau <strong>air matang yang sudah dingin</strong>. Jangan pakai alkohol atau air panas.' },
    { art: 'keringkan', title: 'Keringkan sekitarnya', text: 'Tepuk-tepuk kulit <strong>di sekitar</strong> luka dengan kasa bersih sampai kering. Jangan digosok.' },
    { art: 'tutup', title: 'Tutup dengan kasa steril', text: 'Tutup luka dengan kasa steril kering. Rekatkan plester <strong>di kulit yang sehat</strong>, tidak melingkar ketat.' },
    { art: 'istirahat', title: 'Jangan menapak', text: 'Istirahatkan kaki. Jika harus berjalan, pakai alas kaki tertutup yang longgar dan kurangi langkah.' },
    { art: 'faskes', title: 'Bawa ke faskes', text: 'Bawa ke Puskesmas/RS sesuai warna hasil. Ganti kasa bila basah atau kotor.' }
  ],
  firstAidDont: [
    'Mengoles salep sembarangan, bubuk kopi, pasta gigi, minyak, atau ramuan.',
    'Merendam kaki di air hangat/panas atau menempelkan kompres panas.',
    'Memecahkan lepuh, memotong kulit mati, atau mencungkil kapalan sendiri.',
    'Menutup luka dengan plastik atau perban yang dililit ketat.'
  ],

  /* ---------------- BERANDA: EDUKASI ---------------- */
  homeEdu: [
    {
      id: 'diabetes', icon: 'droplet', tag: '1', title: 'Diabetes',
      lead: 'Diabetes melitus adalah penyakit menahun ketika kadar gula darah tinggi karena tubuh kurang menghasilkan insulin atau tidak dapat memakainya dengan baik.',
      points: [
        'Gula darah yang tinggi bertahun-tahun <strong>merusak saraf dan pembuluh darah kecil</strong> — paling cepat terasa di kaki.',
        'Kaki menjadi lebih mudah terluka, dan luka lebih <strong>lambat sembuh</strong> serta mudah terinfeksi.',
        'Minum obat sesuai anjuran, cek gula darah teratur, dan ikut kontrol rutin (misalnya Prolanis) di Puskesmas.'
      ]
    },
    {
      id: 'neuropati', icon: 'activity', tag: '2', title: 'Neuropati diabetik',
      lead: 'Neuropati diabetik adalah kerusakan saraf akibat diabetes. Biasanya dimulai dari ujung jari kaki lalu naik perlahan.',
      points: [
        'Gejalanya: <strong>kesemutan, baal/mati rasa</strong>, rasa terbakar atau tertusuk jarum (sering memburuk saat malam), kaki terasa tebal, dan kulit kering pecah-pecah.',
        'Bahayanya: kaki <strong>tidak merasakan sakit</strong>. Lecet karena sepatu, tertusuk benda, atau air terlalu panas tidak disadari.',
        'Bisa dicek di rumah dalam 1 menit dengan tes sentuhan 6 ujung jari (Ipswich Touch Test) — ada di Cek Kaki.'
      ]
    },
    {
      id: 'ulkus', icon: 'alert-triangle', tag: '3', title: 'Ulkus (luka) kaki diabetik',
      lead: 'Ulkus diabetik adalah luka terbuka pada kaki penyandang diabetes yang sulit sembuh — sering di telapak depan, ujung jari, dan tumit.',
      points: [
        'Hingga <strong>1 dari 3</strong> penyandang diabetes mengalami luka kaki sepanjang hidupnya (IWGDF 2023).',
        'Karena mati rasa, luka sering <strong>tidak nyeri</strong> sehingga terlambat ditangani, lalu terinfeksi hingga ke tulang dan bisa berujung <strong>amputasi</strong>.',
        'Kabar baiknya, sebagian besar bisa <strong>dicegah</strong>: cek kaki setiap hari, alas kaki yang tepat, dan segera ke faskes bila ada luka.'
      ]
    }
  ],

  /* ---------------- PERAWATAN: TANDA BAHAYA ---------------- */
  eduSigns: [
    { title: 'Luka terbuka / borok', photo: 'ulkus', level: 'oranye', ciri: 'Kulit terbuka, lecet, atau luka bolong — walau kecil dan tidak sakit.', boleh: 'Tutup kasa steril dan periksakan ke faskes dalam 24 jam.', dilarang: 'Jangan diolesi ramuan, bubuk kopi, atau salep tanpa resep.' },
    { title: 'Nanah, bau, merah-panas', photo: 'selulitis', level: 'merah', ciri: 'Luka bernanah atau berbau; kaki bengkak, merah, dan panas yang meluas; bisa disertai demam.', boleh: 'Segera ke IGD rumah sakit hari ini juga.', dilarang: 'Jangan menunggu atau mengobati sendiri di rumah.' },
    { title: 'Kulit menghitam', photo: 'gangren', level: 'merah', ciri: 'Kulit atau jari berubah hitam/kebiruan, terasa dingin — tanda jaringan mati.', boleh: 'Segera ke IGD rumah sakit.', dilarang: 'Jangan dipijat, dikompres panas, atau dikerok.' },
    { title: 'Lepuh', photo: 'lepuh', level: 'kuning', ciri: 'Gelembung berisi cairan akibat gesekan alas kaki.', boleh: 'Lindungi dengan kasa steril, pakai alas kaki longgar, periksakan.', dilarang: 'Jangan dipecahkan sendiri — rentan infeksi.' },
    { title: 'Kapalan tebal (kalus)', photo: 'kalus', level: 'kuning', ciri: 'Kulit mengeras dan menebal di bawah jari atau tumit.', boleh: 'Oleskan pelembap; minta tenaga kesehatan menipiskannya.', dilarang: 'Jangan disilet, digunting, atau ditempel plester obat kapalan.' },
    { title: 'Kulit pecah-pecah', photo: 'retak', level: 'kuning', ciri: 'Retakan kering, terutama di tumit.', boleh: 'Oleskan pelembap setelah mandi (bukan di sela jari).', dilarang: 'Jangan biarkan retakan dalam dan berdarah tanpa diperiksakan.' },
    { title: 'Bentuk kaki berubah', photo: 'deformitas', level: 'kuning', ciri: 'Jari menekuk/bengkok, tulang menonjol, atau telapak berubah bentuk.', boleh: 'Tanyakan alas kaki atau sol khusus ke tenaga kesehatan.', dilarang: 'Jangan memaksakan sepatu sempit atau berujung runcing.' }
  ],

  dailyChecklist: [
    'Sudah periksa telapak, tumit & sela jari hari ini',
    'Sudah pakai alas kaki, juga di dalam rumah',
    'Sudah keringkan sela jari setelah cuci kaki',
    'Sudah cek bagian dalam sepatu sebelum dipakai'
  ],
  nightRoutine: [
    { title: 'Cuci & keringkan', icon: 'droplet', text: 'Cuci kaki dengan air suam-suam kuku — <strong>cek suhu air dengan siku, bukan kaki</strong>. Keringkan lembut, terutama sela jari.' },
    { title: 'Periksa menyeluruh', icon: 'eye', text: 'Lihat punggung kaki, sela jari, dan telapak di tempat terang. Pakai <strong>cermin</strong> atau minta bantuan keluarga untuk bagian bawah.' },
    { title: 'Lembapkan & potong kuku aman', icon: 'sparkles', text: 'Oleskan pelembap tipis (<strong>hindari sela jari</strong>). Potong kuku lurus, tidak terlalu pendek, dan kikir sudutnya.' }
  ],

  pressurePoints: [
    { name: 'Ujung ibu jari', text: 'Menahan dorongan terakhir saat melangkah. Sering lecet bila ujung sepatu sempit atau pendek.', x: 30, y: 40 },
    { name: 'Pangkal ibu jari', text: 'Bantalan bawah pangkal ibu jari — salah satu titik tekanan tertinggi dan lokasi tersering luka.', x: 36, y: 86 },
    { name: 'Sisi luar telapak depan', text: 'Tertekan saat sepatu terlalu sempit atau cara berjalan miring.', x: 80, y: 94 },
    { name: 'Tengah tumit', text: 'Menerima beban pertama saat menapak. Rawan pecah-pecah dan luka tekan bila sering tanpa alas kaki.', x: 52, y: 188 }
  ],
  footwearGood: [
    'Ujung sepatu lebar dan dalam — jari tidak terjepit.',
    'Bagian dalam halus, tanpa jahitan kasar atau benda menonjol.',
    'Sol empuk yang meredam tekanan.',
    'Kaus kaki katun lembut tanpa karet yang terlalu ketat.',
    'Sediakan 1 pasang sandal khusus dalam rumah: bersih, empuk, sol rata.'
  ],
  footwearBad: [
    'Berjalan tanpa alas kaki (nyeker), termasuk di dalam rumah.',
    'Sepatu sempit, berujung runcing, atau hak tinggi.',
    'Sandal jepit tipis dan keras.',
    'Memakai sepatu tanpa memeriksa bagian dalamnya (kerikil, paku, lipatan).'
  ],

  /* ---------------- VIDEO (YouTube, kanal rumah sakit / tenaga kesehatan) ---------------- */
  videos: [
    { id: '63ZpW9_QvZU', title: 'Penanganan Kaki Diabetes (Ulkus Diabetikum)', channel: 'RS Kariadi Semarang (RS vertikal Kemenkes)', topic: 'Mengenal ulkus' },
    { id: '0DcaauvC4a8', title: 'Cara Melakukan Perawatan Kaki dengan Penyakit Diabetes Melitus', channel: 'RSUD dr. Soeroto Kabupaten Ngawi', topic: 'Perawatan kaki harian' },
    { id: 'KfofQPE9A90', title: 'Cara Aman Obati Luka Kaki Diabetes', channel: 'Eka Hospital', topic: 'Merawat luka' },
    { id: 'pQkTuWkDScQ', title: 'Tips Perawatan Kaki Diabetes agar Terhindar dari Luka Baru dan Amputasi', channel: 'dr. Selvi Arta', topic: 'Mencegah luka baru' },
    { id: 'YXHUG20tj6I', title: 'Senam Kaki Diabetik — Terapi Pasien Neuropati', channel: 'RS Kariadi Semarang (RS vertikal Kemenkes)', topic: 'Senam kaki' }
  ],

  /* ---------------- PANDUAN MEMOTRET ---------------- */
  photoSteps: [
    { title: 'Terang', icon: 'sun', text: 'Cahaya siang atau lampu putih terang. Hindari bayangan dan lampu kilat yang menyilaukan.' },
    { title: 'Jarak ±30 cm', icon: 'ruler', text: 'Kaki memenuhi sebagian besar layar. Tunggu kamera fokus sebelum memotret.' },
    { title: 'Tegak lurus', icon: 'target', text: 'Arahkan kamera tegak lurus ke bagian yang diperiksa. Minta bantuan keluarga untuk telapak.' },
    { title: 'Latar polos', icon: 'image', text: 'Alasi dengan kain/kertas polos berwarna terang.' },
    { title: 'Tidak bergerak', icon: 'camera', text: 'Pegang HP dengan dua tangan agar foto tidak buram.' }
  ],

  /* ---------------- RUJUKAN ---------------- */
  references: [
    { org: 'IWGDF', title: 'IWGDF Guidelines 2023 on the prevention and management of diabetes-related foot disease', url: 'https://iwgdfguidelines.org/guidelines-2023/' },
    { org: 'PERKENI', title: 'Pedoman Pengelolaan dan Pencegahan Diabetes Melitus Tipe 2 Dewasa di Indonesia 2021', url: 'https://pbperkeni.or.id/' },
    { org: 'Kemenkes RI', title: 'KMK No. HK.01.07/MENKES/603/2020 tentang Pedoman Nasional Pelayanan Kedokteran Tata Laksana Diabetes Melitus Tipe 2 Dewasa', url: 'https://www.kemkes.go.id/' },
    { org: 'Kemenkes RI', title: 'Ayo Sehat — portal promosi kesehatan Kementerian Kesehatan', url: 'https://ayosehat.kemkes.go.id/' }
  ],

  /* ---------------- FOTO NYATA BERLISENSI ----------------
     Diisi otomatis dari assets/img/foto/ (lihat assets/img/foto/KREDIT.md).
     sensitive: true = foto luka diburamkan sampai pengguna memilih "Tampilkan". */
  photos: {}
};
