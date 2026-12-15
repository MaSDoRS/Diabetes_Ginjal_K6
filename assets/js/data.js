/*
 * ============================================================
 *  KONTEN CekKaki.id
 *  Seluruh teks skrining, logika, dan edukasi bersumber dari
 *  Dokumen Spesifikasi v1.0 (6 SLR + IWGDF + KDIGO).
 * ============================================================
 */
window.CEKKAKI_DATA = {
  roles: [
    { id: 'pasien', label: 'Saya Penyandang Diabetes', short: 'Pasien', icon: 'user' },
    { id: 'keluarga', label: 'Saya Keluarga / Pendamping', short: 'Keluarga', icon: 'users' },
    { id: 'kader', label: 'Saya Kader Kesehatan', short: 'Kader', icon: 'stethoscope' }
  ],

  dailyChecklist: [
    'Sudah periksa telapak & sela jari hari ini',
    'Sudah pakai alas kaki meski di dalam rumah',
    'Sudah keringkan sela jari setelah cuci kaki',
    'Sudah cek bagian dalam sepatu sebelum dipakai'
  ],

  /* ---------------- MODUL 1: SKRINING KAKI ---------------- */
  footQuestions: [
    {
      id: 'usia',
      label: {
        pasien: 'Berapa usia Anda?',
        keluarga: 'Berapa usia anggota keluarga yang diperiksa?',
        kader: 'Berapa usia pasien?'
      },
      options: [['<45', 'Di bawah 45 tahun'], ['45-59', '45–59 tahun'], ['>=60', '60 tahun ke atas']]
    },
    {
      id: 'lamaDM',
      label: {
        pasien: 'Sudah berapa lama Anda menyandang diabetes?',
        keluarga: 'Sudah berapa lama ia menyandang diabetes?',
        kader: 'Sudah berapa lama pasien menyandang diabetes?'
      },
      options: [['<5', 'Kurang dari 5 tahun'], ['5-10', '5–10 tahun'], ['>10', 'Lebih dari 10 tahun'], ['tidak-tahu', 'Tidak tahu']]
    },
    {
      id: 'riwayatLuka',
      label: {
        pasien: 'Apakah Anda pernah mengalami luka kaki diabetik sebelumnya?',
        keluarga: 'Apakah ia pernah mengalami luka kaki diabetik sebelumnya?',
        kader: 'Apakah pasien pernah mengalami luka kaki diabetik sebelumnya?'
      },
      options: [['ya', 'Ya, pernah mengalami luka sulit sembuh'], ['tidak', 'Tidak pernah']]
    },
    {
      id: 'amputasi',
      label: {
        pasien: 'Apakah Anda pernah menjalani amputasi jari atau kaki?',
        keluarga: 'Apakah ia pernah menjalani amputasi jari atau kaki?',
        kader: 'Apakah pasien pernah menjalani amputasi jari atau kaki?'
      },
      options: [['ya', 'Ya'], ['tidak', 'Tidak']]
    },
    {
      id: 'kesemutan',
      label: {
        pasien: 'Apakah Anda sering merasa kesemutan, baal, atau seperti tertusuk jarum di kaki?',
        keluarga: 'Apakah ia sering merasa kesemutan, baal, atau seperti tertusuk jarum di kaki?',
        kader: 'Apakah pasien sering merasa kesemutan, baal, atau seperti tertusuk jarum di kaki?'
      },
      options: [['sering', 'Ya, sering'], ['kadang', 'Kadang-kadang'], ['tidak', 'Tidak pernah']]
    }
  ],

  /* Urutan sentuhan sesuai panduan Ipswich Touch Test */
  ipttPoints: [
    { label: 'Ibu jari kanan', short: 'Ibu jari', foot: 'Kanan' },
    { label: 'Jari kelingking kanan', short: 'Kelingking', foot: 'Kanan' },
    { label: 'Jari tengah kanan', short: 'Jari tengah', foot: 'Kanan' },
    { label: 'Ibu jari kiri', short: 'Ibu jari', foot: 'Kiri' },
    { label: 'Jari kelingking kiri', short: 'Kelingking', foot: 'Kiri' },
    { label: 'Jari tengah kiri', short: 'Jari tengah', foot: 'Kiri' }
  ],

  visualItems: [
    { id: 'luka', title: 'Luka Terbuka / Borok', desc: 'Kulit robek, berdarah, atau lecet dalam yang tidak kunjung kering.', flag: 'darurat', illus: 'luka' },
    { id: 'nanah', title: 'Nanah / Bau Tidak Sedap / Bengkak Merah Panas', desc: 'Tanda infeksi aktif atau peradangan akut pada kaki.', flag: 'darurat', illus: 'nanah' },
    { id: 'lepuh', title: 'Lepuh (Blister)', desc: 'Kantung berisi cairan akibat gesekan sandal/sepatu.', flag: 'tinggi', illus: 'lepuh' },
    { id: 'deformitas', title: 'Deformitas (Perubahan Bentuk Kaki)', desc: 'Jari menekuk (claw/hammer toe), tulang menonjol (bunion), atau telapak rata/cekung ekstrem.', flag: 'tinggi', illus: 'deformitas' },
    { id: 'kalus', title: 'Kalus (Kapalan Tebal) / Fisura (Kulit Retak)', desc: 'Penebalan kulit keras di tumit atau bawah jari, atau retakan kulit kering.', flag: 'sedang', illus: 'kalus' },
    { id: 'eritema', title: 'Eritema (Kemerahan Menetap)', desc: 'Area kulit kemerahan yang tidak hilang setelah 15 menit melepas alas kaki.', flag: 'sedang', illus: 'eritema' },
    { id: 'normal', title: 'Tidak Ada Kelainan Visual', desc: 'Kulit kaki mulus, lembap wajar, tidak ada luka atau kemerahan.', flag: 'normal', illus: 'normal' }
  ],

  footResults: {
    darurat: {
      label: 'DARURAT',
      sub: 'Luka Aktif — Segera ke IGD',
      icon: 'alert-triangle',
      title: 'Kondisi Kaki Memerlukan Penanganan Medis Segera.',
      actions: [
        'Segera ke IGD Rumah Sakit atau Puskesmas <strong>hari ini juga</strong>.',
        '<strong>JANGAN</strong> menginjakkan kaki yang luka (istirahatkan / <em>offloading</em>).',
        '<strong>JANGAN</strong> mengoleskan salep sembarangan, minyak panas, atau merendam kaki di air hangat.',
        'Tutup ringan dengan kasa steril bersih selama perjalanan.'
      ],
      edu: 'darurat'
    },
    tinggi: {
      label: 'RISIKO TINGGI',
      sub: 'Kategori IWGDF 2–3',
      icon: 'alert-triangle',
      title: 'Kaki Anda Berisiko Tinggi Mengalami Luka Diabetik.',
      actions: [
        'Jadwalkan pemeriksaan ke dokter/Puskesmas dalam waktu <strong>kurang dari 1 minggu</strong> untuk tes monofilamen & evaluasi alas kaki.',
        '<strong>WAJIB</strong> memakai alas kaki empuk bahkan saat berjalan di dalam rumah (jangan pernah nyeker).',
        'Periksa telapak kaki setiap malam dibantu keluarga atau cermin.'
      ],
      edu: 'alas-kaki'
    },
    sedang: {
      label: 'RISIKO SEDANG',
      sub: 'Kategori IWGDF 1',
      icon: 'alert-circle',
      title: 'Kaki Anda Perlu Perhatian & Perawatan Rutin.',
      actions: [
        'Kontrol kaki rutin ke Puskesmas/Prolanis setiap <strong>1–3 bulan</strong>.',
        '<strong>JANGAN</strong> memotong kapalan sendiri dengan silet/gunting tajam.',
        'Oleskan pelembap di punggung dan telapak kaki (hindari sela jari).',
        'Pilih sandal/sepatu berujung lebar dan bersol empuk.'
      ],
      edu: 'tanda'
    },
    rendah: {
      label: 'RISIKO RENDAH',
      sub: 'Kategori IWGDF 0',
      icon: 'check-circle',
      title: 'Kaki Anda Saat Ini dalam Kondisi Baik — Pertahankan!',
      actions: [
        'Tetap cek kondisi kaki secara mandiri setiap malam sebelum tidur.',
        'Lakukan kontrol kaki rutin minimal <strong>1 kali setahun</strong> di Puskesmas.',
        'Jaga gula darah terkontrol dan tetap pakai alas kaki yang nyaman.'
      ],
      edu: 'cara-cek'
    }
  },

  /* ---------------- MODUL 2: CEK GINJAL ---------------- */
  kidneyQuestions: [
    {
      id: 'hba1c', num: 1, title: 'Kadar HbA1c terakhir',
      help: 'HbA1c = rata-rata gula darah 3 bulan terakhir (hasil lab darah).',
      options: [['<7', 'Di bawah 7% (Terkontrol)'], ['7-8', '7% – 8%'], ['>8', 'Di atas 8% (Tinggi)'], ['belum', 'Belum pernah cek dalam 6 bulan terakhir']]
    },
    {
      id: 'td', num: 2, title: 'Tekanan darah / riwayat hipertensi',
      help: 'Gunakan hasil ukur tensi terakhir di Puskesmas/Posbindu.',
      options: [['normal', 'Normal (di bawah 130/80)'], ['sedikit', 'Sedikit tinggi (130/80 – 139/89)'], ['tinggi', 'Tinggi (140/90 atau lebih, atau minum obat hipertensi)']]
    },
    {
      id: 'lama', num: 3, title: 'Lama menyandang diabetes',
      help: 'Dihitung sejak pertama kali didiagnosis diabetes oleh dokter.',
      options: [['<5', 'Kurang dari 5 tahun'], ['5-10', '5–10 tahun'], ['>10', 'Lebih dari 10 tahun']]
    },
    {
      id: 'protein', num: 4, title: 'Gejala / riwayat proteinuria',
      help: 'Proteinuria = ada protein (albumin) yang bocor ke urin.',
      options: [['ya', 'Urin sering berbusa / pernah dinyatakan ada protein di urin'], ['tidak', 'Tidak ada / Tidak tahu']]
    },
    {
      id: 'lab', num: 5, title: 'Hasil lab eGFR / UACR (opsional)', optional: true,
      help: 'eGFR = fungsi saringan ginjal (darah). UACR = kadar albumin di urin. Lewati jika tidak punya.',
      options: [['abnormal', 'eGFR di bawah 60 atau UACR 30 mg/g ke atas'], ['normal', 'Normal'], ['tidak', 'Tidak punya hasil lab']]
    }
  ],

  kidneyResults: {
    tinggi: {
      label: 'RISIKO TINGGI DKD',
      sub: 'Ada faktor risiko ginjal diabetik',
      icon: 'alert-triangle',
      title: 'Anda memiliki faktor risiko gangguan ginjal diabetik.',
      text: 'Karena penyakit ginjal tahap awal sering <strong>TIDAK bergejala</strong>, sangat disarankan meminta pemeriksaan lab <strong>eGFR (darah)</strong> dan <strong>UACR / albumin urin</strong> saat kontrol rutin di Puskesmas atau sebagai peserta Prolanis.'
    },
    rendah: {
      label: 'RISIKO RENDAH–SEDANG',
      sub: 'Faktor risiko terkontrol',
      icon: 'check-circle',
      title: 'Faktor risiko ginjal Anda tergolong rendah saat ini.',
      text: 'Pertahankan target <strong>HbA1c &lt;7%</strong>, jaga <strong>tekanan darah &lt;130/80</strong>, hindari konsumsi obat pereda nyeri (NSAID) sembarangan tanpa resep dokter, dan lakukan <strong>cek fungsi ginjal rutin setahun sekali</strong>.'
    }
  },

  /* ---------------- MODUL 3: EDUKASI ---------------- */
  eduTabs: [
    { id: 'tanda', label: 'Tanda Luka Awal', icon: 'eye' },
    { id: 'cara-cek', label: 'Cara Cek Kaki', icon: 'moon' },
    { id: 'alas-kaki', label: 'Alas Kaki & Tekanan', icon: 'shoe' },
    { id: 'ginjal', label: 'Ginjal', icon: 'kidney' },
    { id: 'video', label: 'Video Pendek', icon: 'play' }
  ],

  eduSigns: [
    { title: 'Kalus (Kapalan Tebal)', illus: 'kalus', ciri: 'Kulit mengeras, menebal, kadang kekuningan di bawah jari atau tumit.', boleh: 'Oleskan pelembap ringan; periksakan ke perawat/dokter jika menebal.', dilarang: 'JANGAN disilet, dipotong gunting, atau ditempel plester obat kapalan (asam salisilat).' },
    { title: 'Eritema (Kemerahan)', illus: 'eritema', ciri: 'Bercak merah atau hangat saat diraba yang tidak hilang >15 menit setelah lepas sandal.', boleh: 'Istirahatkan kaki, cek apakah sandal/sepatu terlalu sempit.', dilarang: 'JANGAN diabaikan atau dikompres air panas/es batu.' },
    { title: 'Lepuh (Blister)', illus: 'lepuh', ciri: 'Gelembung kulit berisi cairan akibat gesekan.', boleh: 'Lindungi dengan kasa steril lembut, pakai alas kaki longgar.', dilarang: 'JANGAN dipecahkan sendiri karena rentan infeksi berat.' },
    { title: 'Fisura (Kulit Retak)', illus: 'fisura', ciri: 'Retakan kering terutama di area tumit.', boleh: 'Rutin oleskan lotion/krim pelembap setelah mandi.', dilarang: 'JANGAN biarkan retakan mengering dalam; jangan oles pelembap di sela jari.' },
    { title: 'Deformitas Kaki', illus: 'deformitas', ciri: 'Jari kaki menekuk, tumpang tindih, atau benjolan tulang baru.', boleh: 'Konsultasikan kebutuhan sepatu/insole khusus ke klinik rehab medik.', dilarang: 'JANGAN memaksakan memakai sepatu berujung runcing/sempit.' },
    { title: 'Luka Terbuka / Nanah', illus: 'luka', danger: true, ciri: 'Kulit robek, berair, bernanah, bengkak, atau berbau.', boleh: 'Tutup kasa bersih dan SEGERA ke Puskesmas/IGD.', dilarang: 'JANGAN diobati ramuan tradisional/bubuk kopi/salep tanpa resep.' }
  ],

  nightRoutine: [
    { title: 'Cuci & Keringkan', icon: 'droplet', text: 'Cuci kaki dengan air suam-suam kuku — <strong>cek suhu air dengan siku, bukan kaki</strong>, karena kaki bisa mati rasa. Keringkan lembut dengan handuk, terutama di sela-sela jari agar tidak lembap dan berjamur.' },
    { title: 'Periksa Menyeluruh', icon: 'eye', text: 'Lihat punggung kaki, sela jari, dan telapak kaki di ruangan terang. Gunakan <strong>cermin bergagang</strong> atau minta bantuan keluarga untuk melihat bagian bawah telapak.' },
    { title: 'Lembapkan & Potong Kuku Aman', icon: 'sparkles', text: 'Oleskan pelembap tipis di punggung dan telapak (<strong>hindari sela jari</strong>). Potong kuku lurus mendatar, tidak terlalu pendek, dan kikir sudutnya agar tidak menusuk kulit.' }
  ],

  ipttGuide: [
    'Minta pasien berbaring atau duduk santai <strong>tanpa alas kaki dan kaus kaki</strong>, lalu tutup mata.',
    'Pendamping menyentuh <strong>ringan</strong> ujung jari kaki menggunakan ujung jari telunjuk selama 1–2 detik (<strong>JANGAN</strong> ditekan, dicubit, atau diketuk).',
    'Urutan 6 titik: Ibu jari kanan → Kelingking kanan → Jari tengah kanan → Ibu jari kiri → Kelingking kiri → Jari tengah kiri.',
    'Tanyakan <strong>"Terasa?"</strong> pada setiap sentuhan. Catat titik yang <strong>TIDAK TERASA</strong>.'
  ],

  pressurePoints: [
    { id: 0, name: 'Ujung Ibu Jari (Hallux)', text: 'Menahan dorongan terakhir saat melangkah. Sering lecet bila ujung sepatu sempit atau pendek.', x: 30, y: 40 },
    { id: 1, name: 'Pangkal Ibu Jari (Metatarsal 1)', text: 'Bantalan bawah pangkal ibu jari — salah satu titik tekanan puncak tertinggi dan lokasi tersering ulkus.', x: 36, y: 86 },
    { id: 2, name: 'Sisi Luar Telapak Depan (Metatarsal 5)', text: 'Bagian luar telapak depan, tertekan saat sepatu terlalu sempit atau cara berjalan miring.', x: 80, y: 94 },
    { id: 3, name: 'Bagian Tengah Tumit (Heel)', text: 'Menerima beban pertama saat kaki menapak. Rawan retak (fisura) dan luka tekan bila sering nyeker.', x: 52, y: 188 }
  ],

  footwearGood: [
    'Ujung sepatu lebar dan dalam (<em>wide toe box</em>) — jari tidak terjepit.',
    'Tidak ada jahitan kasar atau benda menonjol di bagian dalam.',
    'Sol / insole empuk yang meredam & meratakan tekanan (prinsip <em>offloading</em> seperti insole medis/gyroid).',
    'Kaus kaki katun lembut tanpa karet pengencang berlebihan.',
    'Sediakan 1 pasang sandal khusus dalam rumah: bersih, empuk, sol rata.'
  ],
  footwearBad: [
    'Berjalan nyeker (tanpa alas kaki), termasuk di dalam rumah.',
    'Sepatu berujung runcing, sempit, atau hak tinggi.',
    'Sandal jepit tipis yang keras dan tidak menopang kaki.',
    'Memakai sepatu tanpa memeriksa bagian dalamnya (kerikil, paku, lipatan).'
  ],

  kidneyTargets: [
    { value: '<7%', label: 'Target HbA1c', icon: 'droplet' },
    { value: '<130/80', label: 'Target tekanan darah (mmHg)', icon: 'activity' },
    { value: '1×/tahun', label: 'Cek lab eGFR & UACR', icon: 'clipboard' }
  ],

  videos: [
    { title: '3 Tanda Bahaya di Kaki Diabetes yang Sering Dianggap Sepele', dur: '45–60 dtk', hook: 'Kapalan di kaki penderita diabetes BUKAN hal biasa!', poin: 'Visual kalus, kemerahan menetap, dan kulit retak + bahaya memotong kapalan pakai silet.', cta: 'Cek kondisi kakimu gratis di CekKaki.id!', link: '#/cek-kaki' },
    { title: 'Jangan Pernah Nyeker di Dalam Rumah!', dur: '45 dtk', hook: 'Tahukah kamu, mayoritas luka kaki diabetes justru berawal di dalam rumah?', poin: 'Fakta riset kepatuhan alas kaki di rumah + tips sediakan sandal khusus dalam rumah yang empuk.', cta: 'Baca panduan pilih alas kaki aman.', link: '#/edukasi/alas-kaki' },
    { title: 'Tes Saraf Kaki di Rumah Cuma 1 Menit (Ipswich Touch Test)', dur: '60 dtk', hook: 'Cara gampang cek apakah kaki orang tua mulai mati rasa, tanpa alat!', poin: 'Demo anggota keluarga menyentuh ringan 6 ujung jari kaki pasien dengan mata tertutup.', cta: 'Ikuti panduan interaktifnya.', link: '#/cek-kaki' },
    { title: 'Gula Tinggi Bukan Cuma Soal Kaki, Waspadai Ginjal Senyap!', dur: '50 dtk', hook: 'Penyakit ginjal diabetes sering datang tanpa rasa sakit sama sekali.', poin: 'Pentingnya cek HbA1c, tensi, eGFR, dan UACR di Puskesmas/Prolanis.', cta: 'Cek tingkat kesadaran risiko ginjalmu.', link: '#/cek-ginjal' },
    { title: 'Cara Foto Kaki yang Benar untuk Ditunjukkan ke Dokter', dur: '45 dtk', hook: 'Mau konsultasi luka kaki ke dokter? Jangan asal foto buram!', poin: 'Pencahayaan terang, jarak 20–30 cm, latar polos, foto telapak & sela jari.', cta: 'Lihat panduan foto lengkap.', link: '#/darurat' }
  ],

  /* ---------------- MODUL 4: DARURAT ---------------- */
  photoSteps: [
    { title: 'Cahaya terang', icon: 'sun', text: 'Gunakan pencahayaan terang/lampu putih. Hindari bayangan gelap di kaki.' },
    { title: 'Sudut tegak lurus', icon: 'users', text: 'Minta bantuan keluarga agar kamera tegak lurus menghadap kaki.' },
    { title: 'Jarak 20–30 cm', icon: 'ruler', text: 'Atur jarak hingga seluruh telapak masuk bingkai foto dan tetap tajam.' },
    { title: 'Latar polos', icon: 'image', text: 'Gunakan latar belakang polos seperti kain atau lantai bersih.' },
    { title: 'Ambil 3 sudut', icon: 'camera', text: 'Foto telapak kaki, punggung kaki, dan area yang mencurigakan — lalu tunjukkan langsung ke dokter/perawat.' }
  ],

  /* ---------------- MATRIKS 6 SLR ---------------- */
  slr: [
    { title: 'Edukasi Perawatan Kaki & Pengenalan Luka', finding: 'Edukasi aktif/visual meningkatkan perilaku perawatan kaki; pelibatan keluarga (caregiver) sangat efektif.', impl: 'Pilihan peran Keluarga, tab 6 Tanda Bahaya Luka Awal bergambar, dan video pendek.' },
    { title: 'Klasifikasi Risiko DFU dari Citra Smartphone', finding: 'AI foto smartphone belum matang untuk penggunaan mandiri; akurasi turun pada foto buram/gelap.', impl: 'Tidak memakai diagnosis AI — skrining berbasis aturan IWGDF + checklist visual + panduan foto untuk dokter.' },
    { title: 'Monitoring Kepatuhan Alas Kaki (Smart Socks)', finding: 'Kepatuhan terendah terjadi di dalam rumah; aplikasi lansia gagal karena teks kecil & bahasa asing.', impl: 'UI ramah lansia (teks besar, A+/A-), kampanye "Jangan Nyeker di Rumah", dan checklist harian.' },
    { title: 'Insole 3D Gyroid (Offloading Tekanan)', finding: 'Tekanan puncak tertinggi di kepala metatarsal & tumit; offloading menurunkan tekanan 20–30%.', impl: 'Peta interaktif 4 titik rawan tekanan dan panduan memilih alas kaki peredam tekanan.' },
    { title: 'Tes Monofilamen Semmes-Weinstein (SWM)', finding: 'Monofilamen 10-g perlu kalibrasi & teknik di faskes; Ipswich Touch Test direkomendasikan sebagai alternatif.', impl: 'Panduan interaktif Ipswich Touch Test 6 titik oleh keluarga + edukasi cek monofilamen rutin.' },
    { title: 'Prediksi Risiko Penyakit Ginjal Diabetik (DKD)', finding: 'DKD sering tanpa gejala; parameter rutin paling berpengaruh: HbA1c, eGFR, UACR, tekanan darah, lama DM.', impl: 'Modul Cek Kesadaran Risiko Ginjal + edukasi pentingnya lab eGFR & UACR di Puskesmas.' }
  ]
};
