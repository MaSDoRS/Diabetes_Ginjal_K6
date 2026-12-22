/*
 * ============================================================
 *  CekKaki.my.id — Aplikasi utama (Vanilla JS, tanpa dependensi)
 *  Fokus: deteksi dini & triase luka (ulkus) kaki diabetik.
 *  Menu: #/ (Beranda)  #/cek-kaki  #/perawatan/<tab>  #/darurat
 *  Lainnya: #/hasil (ringkasan)  #/tentang-model
 * ============================================================
 */
(function () {
  'use strict';

  var CFG = window.CEKKAKI_CONFIG || {};
  var D = window.CEKKAKI_DATA;
  var app = document.getElementById('app');
  /* Unduhan APK Android. Disembunyikan bila web dibuka di dalam aplikasinya (Android WebView, penanda "; wv)"). */
  var APK = { url: 'assets/unduh/CekKaki.apk', size: '16 MB' };
  var IN_APP = /; wv\)/.test(navigator.userAgent || '');
  if (IN_APP) document.documentElement.classList.add('in-app');

  /* =========================================================
   *  UTILITAS
   * ======================================================= */
  var K = {
    role: 'ck_role',
    font: 'ck_fontscale',
    daily: 'ck_daily',
    cek: 'ck_cek_last',
    history: 'ck_riwayat',
    survey: 'ck_survey'
  };
  /* Kunci versi lama (modul ginjal, skrining lama) dibersihkan sekali. */
  var OLD_KEYS = ['ck_foot_last', 'ck_kidney_last', 'ck_history', 'ck_photo_last'];

  var store = {
    get: function (k, def) {
      try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* penuh / diblokir */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function stripTags(s) { return String(s).replace(/<[^>]+>/g, ''); }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtDate(iso) {
    try { return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; }
  }

  function getRole() { return store.get(K.role, 'pasien') === 'keluarga' ? 'keluarga' : 'pasien'; }

  var toastTimer;
  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 3200);
  }

  function getSiteUrl() {
    if (CFG.siteUrl) return CFG.siteUrl;
    var h = location.hostname;
    var isLocal = !/^https?:$/.test(location.protocol) || h === 'localhost' || h === '' ||
      /^127\./.test(h) || /^192\.168\./.test(h) || /^10\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
    return isLocal ? '' : location.origin + location.pathname;
  }

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return Promise.resolve(ok);
    }
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(function () { return true; }, fallback);
    return fallback();
  }

  /* ---------- Analitik ringan (opsional) ---------- */
  function initAnalytics() {
    var a = CFG.analytics || {};
    if (a.ga4Id) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(a.ga4Id);
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', a.ga4Id, { send_page_view: false });
    }
    if (a.umamiSrc && a.umamiWebsiteId) {
      var u = document.createElement('script');
      u.defer = true; u.src = a.umamiSrc;
      u.setAttribute('data-website-id', a.umamiWebsiteId);
      u.setAttribute('data-auto-track', 'false');
      document.head.appendChild(u);
    }
  }
  function track(name, params) {
    try {
      if (window.gtag) window.gtag('event', name, params || {});
      if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, params || {});
    } catch (e) { /* analitik tidak boleh mengganggu aplikasi */ }
  }
  function trackPage(path) {
    try {
      var p = '/' + path;
      if (window.gtag) window.gtag('event', 'page_view', { page_path: p, page_title: document.title });
      if (window.umami && typeof window.umami.track === 'function') window.umami.track(function (props) { props.url = p; props.title = document.title; return props; });
    } catch (e) { /* abaikan */ }
  }

  /* =========================================================
   *  IKON (gaya Lucide, inline SVG)
   * ======================================================= */
  var ICONS = {
    'home': '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    'foot': '<path d="M8.6 21.5c-2.3 0-3.4-1.8-3.4-4.2 0-2.6 1.3-4.3 1.3-6.6C6.5 8.6 7 6.2 9.4 6.2c2.2 0 3 1.9 3 4.4 0 2.3-1 3.6-1 5.9 0 2.3.4 5-2.8 5z"/><circle cx="14.6" cy="4.3" r="1.5"/><circle cx="17.4" cy="6.2" r="1.2"/><circle cx="19" cy="9" r="1"/>',
    'book': '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    'play': '<circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4z"/>',
    'phone': '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    'alert-triangle': '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'alert-circle': '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'share': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>',
    'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    'chat': '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    'arrow-left': '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    'user': '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    'users': '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8"/><path d="M22 21a7 7 0 0 0-4-6.3"/>',
    'stethoscope': '<path d="M5 3v5a5 5 0 0 0 10 0V3"/><path d="M10 13v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="12" r="2"/>',
    'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
    'eye': '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.9 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M2 2l20 20"/>',
    'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'refresh': '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    'trash': '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'moon': '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    'hand': '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
    'clipboard': '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    'activity': '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    'droplet': '<path d="M12 2.7 6.3 8.4a8 8 0 1 0 11.4 0z"/>',
    'sparkles': '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    'shoe': '<path d="M2 17h20v-1.5c0-2-1.8-3-3.8-3.5L13 11l-2-4H5.5L2 12.5z"/><path d="M2 17v2.5h20V17"/><path d="M9 10.5l1.5-1M11 12l1.5-1"/>',
    'ruler': '<path d="M21.3 15.3 8.7 2.7a1 1 0 0 0-1.4 0L2.7 7.3a1 1 0 0 0 0 1.4l12.6 12.6a1 1 0 0 0 1.4 0l4.6-4.6a1 1 0 0 0 0-1.4z"/><path d="m7.5 10.5 2-2M10.5 13.5l2-2M13.5 16.5l2-2"/>',
    'image': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    'list': '<path d="m3 7 2 2 4-4"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8M13 12h8M13 18h8"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'star': '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    'ban': '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    'external': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    'heart': '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    'cpu': '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    'layers': '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    'target': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    'scan': '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    'bandage': '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="M10 10h.01M14 14h.01M10 14h.01M14 10h.01"/>',
    'hospital': '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M12 8v6M9 11h6"/><path d="M10 21v-3h4v3"/>'
  };

  function ic(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }

  /* =========================================================
   *  GAMBAR: telapak kaki (diagram), foto nyata, ilustrasi P3K
   * ======================================================= */
  var FOOT_BODY = 'M22 62C10 90 10 130 20 165C28 195 38 216 58 216C78 216 86 196 84 168C82 140 92 110 94 84C95 68 86 58 72 56C56 54 36 52 22 62Z';
  var TOES = [[30, 41, 13, 17.5], [52, 34, 8, 10.5], [66, 39, 7, 9.5], [78, 48, 6.5, 8.5], [88, 61, 6, 7.5]];
  var SKIN = '#FCE3D3', SKIN_LINE = '#E3AE8D';

  function footShape(fill, stroke, sw) {
    fill = fill || SKIN; stroke = stroke || SKIN_LINE; sw = sw || 3;
    var s = '<path d="' + FOOT_BODY + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
    TOES.forEach(function (t) {
      s += '<ellipse cx="' + t[0] + '" cy="' + t[1] + '" rx="' + t[2] + '" ry="' + t[3] + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
    });
    return s;
  }

  /* Foto nyata berlisensi (assets/js/foto.js). sensitive = diburamkan dulu. */
  function photoFig(key, caption, cls) {
    var p = D.photos && D.photos[key];
    if (!p) return '';
    var credit = 'Foto: ' + esc(p.author) + ' · <a href="' + esc(p.licenseUrl) + '" target="_blank" rel="noopener">' + esc(p.license) + '</a> · <a href="' + esc(p.sourceUrl) + '" target="_blank" rel="noopener">Wikimedia Commons</a>';
    return '<figure class="rphoto' + (p.sensitive ? ' is-sensitive' : '') + (cls ? ' ' + cls : '') + '">' +
      '<div class="rphoto__frame"><img src="' + esc(p.src) + '" alt="' + esc(p.alt) + '" loading="lazy" width="' + (p.w || 640) + '" height="' + (p.h || 480) + '"' + (p.pos ? ' style="object-position:' + esc(p.pos) + '"' : '') + '>' +
      (p.sensitive ? '<button type="button" class="rphoto__reveal" data-action="reveal-photo">' + ic('eye') + '<span>Foto luka nyata<br><small>Ketuk untuk melihat</small></span></button>' +
        '<button type="button" class="rphoto__hide" data-action="hide-photo">' + ic('eye-off') + '<span>Buramkan lagi</span></button>' : '') +
      '</div><figcaption>' + (caption ? '<span>' + caption + '</span>' : '') + '<small class="rphoto__credit">' + credit + '</small></figcaption></figure>';
  }

  /* Ilustrasi langkah pertolongan pertama: assets/js/ilustrasi.js (dipakai juga oleh poster) */
  var FA_IMG = { cuci: 1, bilas: 1, keringkan: 1, tutup: 1, istirahat: 1, faskes: 1 };   // assets/img/ilustrasi/fa-<nama>.jpg
  function faArt(name) {
    if (FA_IMG[name]) return '<img class="fa-art fa-art--img" src="assets/img/ilustrasi/fa-' + name + '.jpg" alt="" loading="lazy" width="720" height="480">';
    return window.CekIlustrasi.faArt(name);
  }

  /* Titik IpTT (koordinat global pada viewBox 0 0 300 250) */
  var IPTT_POS = [[190, 52], [248, 70], [226, 48], [110, 52], [52, 70], [74, 48]];
  function ipttSvg(interactive) {
    var s = '<svg class="iptt-svg" viewBox="0 0 300 256" role="img" aria-label="Ilustrasi 6 titik sentuh ujung jari kaki: ibu jari, jari tengah, dan kelingking pada kaki kanan dan kiri">' +
      '<g transform="translate(140 12) scale(-1 1)">' + footShape() + '</g>' +
      '<g transform="translate(160 12)">' + footShape() + '</g>' +
      '<text x="85" y="250" text-anchor="middle" class="svg-label">Kaki Kiri</text>' +
      '<text x="215" y="250" text-anchor="middle" class="svg-label">Kaki Kanan</text>';
    IPTT_POS.forEach(function (p, i) {
      var numb = interactive && cek.iptt[i];
      s += '<g class="toe-pt' + (numb ? ' is-numb' : '') + '"' + (interactive ? ' data-action="toggle-toe" data-idx="' + i + '"' : '') + '>' +
        '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="13"/>' +
        '<text x="' + p[0] + '" y="' + (p[1] + 5) + '" text-anchor="middle">' + (i + 1) + '</text></g>';
    });
    return s + '</svg>';
  }

  var ppActive = 1;
  function pressureSvg() {
    var s = '<svg class="pressure-svg" viewBox="0 0 160 250" role="img" aria-label="Peta 4 titik rawan tekanan pada telapak kaki">' +
      '<g transform="translate(25 14)">' + footShape('#FFF7ED', '#E3AE8D', 3);
    D.pressurePoints.forEach(function (p, i) {
      s += '<g class="pp' + (i === ppActive ? ' is-active' : '') + '" data-action="pp" data-idx="' + i + '">' +
        '<circle cx="' + p.x + '" cy="' + p.y + '" r="22" class="pp__halo"/>' +
        '<circle cx="' + p.x + '" cy="' + p.y + '" r="13" class="pp__dot"/>' +
        '<text x="' + p.x + '" y="' + (p.y + 5) + '" text-anchor="middle">' + (i + 1) + '</text></g>';
    });
    return s + '</g></svg>';
  }

  /* =========================================================
   *  KOMPONEN UMUM
   * ======================================================= */
  function pageHead(o) {
    return '<section class="page-head' + (o.tone ? ' page-head--' + o.tone : '') + '"><div class="container">' +
      (o.badge ? '<span class="page-head__badge">' + o.badge + '</span>' : '') +
      '<h1 tabindex="-1">' + o.title + '</h1>' +
      (o.sub ? '<p>' + o.sub + '</p>' : '') + '</div></section>';
  }

  function disclaimer() {
    return '<aside class="disclaimer disclaimer--compact" role="note"><div class="disclaimer__icon">' + ic('alert-triangle') + '</div><div>' +
      '<strong class="disclaimer__title">Bukan diagnosis</strong>' +
      '<p>CekKaki.my.id adalah alat bantu edukasi dan skrining awal, <strong>bukan alat diagnosis</strong> dan bukan pengganti pemeriksaan tenaga kesehatan. Jika ragu, periksakan diri ke Puskesmas.</p>' +
      '</div></aside>';
  }

  function radio(name, val, label, checked) {
    return '<label class="option"><input type="radio" name="' + esc(name) + '" value="' + esc(val) + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="option__box"><span class="option__mark" aria-hidden="true"></span><span class="option__label">' + esc(label) + '</span></span></label>';
  }

  function mapsUrl(q) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q); }

  /* Tombol faskes & 119 — tampil langsung di halaman hasil */
  function faskesButtons(level) {
    var urgent = level === 'merah';
    return '<div class="faskes-btns">' +
      (urgent
        ? '<a class="btn btn-danger btn-lg" href="tel:119" data-track="call119">' + ic('phone') + ' Telepon 119 (Ambulans)</a>' +
          '<a class="btn btn-danger-outline btn-lg" href="' + mapsUrl('IGD rumah sakit terdekat') + '" target="_blank" rel="noopener" data-track="maps_igd">' + ic('map-pin') + ' Cari IGD Rumah Sakit Terdekat</a>'
        : '<a class="btn btn-primary btn-lg" href="' + mapsUrl('Puskesmas terdekat') + '" target="_blank" rel="noopener" data-track="maps_puskesmas">' + ic('map-pin') + ' Cari Puskesmas Terdekat</a>' +
          '<a class="btn btn-outline btn-lg" href="' + mapsUrl('Rumah sakit terdekat') + '" target="_blank" rel="noopener" data-track="maps_rs">' + ic('hospital') + ' Cari Rumah Sakit Terdekat</a>' +
          '<a class="btn btn-danger-outline btn-lg" href="tel:119" data-track="call119">' + ic('phone') + ' Telepon 119 (Darurat)</a>') +
      '</div>';
  }

  /* Panduan pertolongan pertama menutup luka (bergambar) */
  function firstAidHtml(compact) {
    return '<section class="card first-aid" id="pertolongan-pertama">' +
      '<h2 class="h3">' + ic('bandage') + ' Pertolongan pertama: menutup luka</h2>' +
      '<p class="muted">Lakukan sambil bersiap ke fasilitas kesehatan. Ini <strong>bukan</strong> pengganti perawatan oleh tenaga kesehatan.</p>' +
      '<ol class="fa-steps">' + D.firstAid.map(function (s, i) {
        return '<li class="fa-step">' + faArt(s.art) + '<div><strong><span class="fa-step__num">' + (i + 1) + '</span>' + s.title + '</strong><p>' + s.text + '</p></div></li>';
      }).join('') + '</ol>' +
      '<div class="fa-dont"><h3 class="h4">' + ic('ban') + ' Jangan lakukan</h3><ul>' + D.firstAidDont.map(function (t) { return '<li>' + ic('x') + '<span>' + t + '</span></li>'; }).join('') + '</ul></div>' +
      (compact ? '' : '<p class="small muted">Siapkan di rumah: kasa steril, plester kertas, dan cairan NaCl 0,9% — tersedia di apotek.</p>') +
      '</section>';
  }

  /* =========================================================
   *  HALAMAN: BERANDA (EDUKASI)
   * ======================================================= */
  /* Foto pendamping tiap topik edukasi di beranda: [kunci foto, keterangan] */
  var EDU_PHOTO = {
    diabetes: { art: 'assets/img/ilustrasi/diabetes.jpg', alt: 'Ilustrasi alat cek gula darah dengan tetes darah, apel, dan obat', cap: 'Cek gula darah teratur membantu mencegah kerusakan saraf dan pembuluh darah.' },
    neuropati: { art: 'assets/img/ilustrasi/neuropati.jpg', alt: 'Ilustrasi telapak kaki dengan saraf yang terganggu dan rasa kesemutan di ujung jari', cap: 'Kerusakan saraf biasanya mulai dari ujung jari kaki.' },
    ulkus: { photo: 'ulkus', cap: 'Contoh ulkus diabetik di telapak kaki.' }
  };
  function eduFig(e) {
    var f = EDU_PHOTO[e.id];
    if (!f) return '';
    if (f.photo) return photoFig(f.photo, f.cap, 'edu-card__media');
    return '<figure class="rphoto edu-card__media edu-card__media--art"><div class="rphoto__frame"><img src="' + f.art + '" alt="' + esc(f.alt) + '" loading="lazy" width="800" height="600"></div>' +
      '<figcaption><span>' + f.cap + '</span></figcaption></figure>';
  }

  function renderHome() {
    var last = store.get(K.cek, null);
    var lastCard = '';
    if (last && D.triage[last.level]) {
      var t = D.triage[last.level];
      lastCard = '<a class="last-strip risk--' + t.tone + '" href="#/hasil">' + ic(t.icon) +
        '<span><small>Hasil cek terakhir • ' + fmtDate(last.date) + '</small><strong>' + t.label + '</strong><em>' + t.when + '</em></span>' + ic('chevron-right') + '</a>';
    }

    app.innerHTML =
      '<section class="hero"><div class="container hero__grid">' +
        '<div class="hero__text">' +
          '<span class="eyebrow">' + ic('foot') + ' Edukasi luka kaki diabetik</span>' +
          '<h1 tabindex="-1">Kenali luka kaki diabetik <span class="hl">sebelum terlambat.</span></h1>' +
          '<p class="lead">Diabetes bisa membuat kaki mati rasa, sehingga luka kecil tidak terasa dan cepat memburuk. Pelajari tanda-tandanya, lalu cek kaki Anda dalam 3 menit.</p>' +
          '<div class="hero__cta">' +
            '<a class="btn btn-primary btn-lg" href="#/cek-kaki" data-action="start-cek">' + ic('foot') + ' Cek Kaki Sekarang</a>' +
            '<a class="btn btn-danger-outline btn-lg" href="#/darurat">' + ic('phone') + ' Ada luka parah? Ke Darurat</a>' +
          '</div>' +
          '<ul class="trust"><li>' + ic('check') + ' Gratis, tanpa login</li><li>' + ic('check') + ' Data tetap di HP Anda</li></ul>' +
        '</div>' +
        '<div class="hero__visual">' + (photoFig('normal', 'Periksa telapak, tumit, dan sela jari setiap hari.', 'rphoto--hero') || heroCard()) + '</div>' +
      '</div></section>' +

      (lastCard ? '<section class="container section">' + lastCard + '</section>' : '') +

      '<section class="container section"><h2 class="section-title">' + ic('book') + ' Yang perlu Anda ketahui</h2>' +
        '<div class="edu-rows">' + D.homeEdu.map(function (e) {
          var pic = eduFig(e);
          return '<article class="edu-card edu-card--' + e.id + (pic ? '' : ' edu-card--nopic') + '" id="edu-' + e.id + '">' + pic +
            '<div class="edu-card__body">' +
            '<header><span class="edu-card__num">' + e.tag + '</span><span class="edu-card__icon">' + ic(e.icon) + '</span><h3>' + e.title + '</h3></header>' +
            '<p class="edu-card__lead">' + e.lead + '</p>' +
            '<ul class="edu-card__list">' + e.points.map(function (p) { return '<li>' + ic('check') + '<span>' + p + '</span></li>'; }).join('') + '</ul>' +
            '</div></article>';
        }).join('') + '</div>' +
      '</section>' +

      '<section class="container section"><div class="cta-big">' +
        '<div><h2>Sudah tahu tandanya? Cek kaki Anda sekarang.</h2>' +
        '<p>Jawab beberapa pertanyaan singkat dan (bila mau) foto kaki. Anda akan mendapat warna hasil dan langkah yang jelas.</p>' +
        '<ul class="level-legend">' +
          ['merah', 'oranye', 'kuning', 'hijau'].map(function (k) { var t = D.triage[k]; return '<li class="risk--' + t.tone + '"><i></i><strong>' + t.label.split(' — ')[0] + '</strong> ' + t.when + '</li>'; }).join('') +
        '</ul></div>' +
        '<a class="btn btn-light btn-lg" href="#/cek-kaki" data-action="start-cek">' + ic('foot') + ' Cek Kaki Sekarang ' + ic('arrow-right') + '</a>' +
      '</div></section>' +

      '<section class="container section"><div class="two-col">' +
        '<a class="link-card" href="#/perawatan/luka">' + ic('bandage') + '<span><strong>Cara menutup luka</strong><small>Pertolongan pertama bergambar</small></span>' + ic('chevron-right') + '</a>' +
        '<a class="link-card" href="#/perawatan/harian">' + ic('eye') + '<span><strong>Cek kaki harian</strong><small>Rutinitas 5 menit sebelum tidur</small></span>' + ic('chevron-right') + '</a>' +
      '</div></section>' +

      '<section class="container section">' + referencesHtml() + '</section>' +

      (IN_APP ? '' : '<section class="container section"><div class="app-card">' +
        '<div class="app-card__ic">' + ic('download') + '</div>' +
        '<div class="app-card__body"><h2>Pasang CekKaki di HP Android</h2>' +
          '<p>Buka CekKaki langsung dari layar utama HP, tanpa mengetik alamat web.</p>' +
          '<p class="app-card__note">' + ic('info') + ' Karena tidak dari Play Store, HP mungkin meminta izin "Instal dari sumber tidak dikenal". Izinkan untuk memasang.</p></div>' +
        '<a class="btn btn-primary btn-lg" href="' + APK.url + '" download="CekKaki.apk" data-track="apk_download">' + ic('download') + ' Unduh APK (' + APK.size + ')</a>' +
      '</div></section>');
  }

  function heroCard() {
    return '<div class="phone" aria-hidden="true"><div class="phone__top"><img src="assets/img/logo.svg" alt="" width="44" height="44"><div><strong>Cek Kaki 2 Langkah</strong><small>± 3 menit</small></div></div>' +
      '<ol class="phone__steps">' +
        '<li><span>1</span><div><strong>Foto kaki (opsional)</strong><small>Komputer menandai area mirip luka</small></div></li>' +
        '<li><span>2</span><div><strong>Ceklis singkat</strong><small>Tanda bahaya, luka, mati rasa, kapalan</small></div></li>' +
      '</ol><div class="phone__levels"><span class="lv lv--darurat">Merah</span><span class="lv lv--tinggi">Oranye</span><span class="lv lv--sedang">Kuning</span><span class="lv lv--rendah">Hijau</span></div></div>';
  }

  function referencesHtml() {
    return '<div class="card refs"><h2 class="h3">' + ic('book') + ' Sumber rujukan</h2>' +
      '<p class="muted">Isi edukasi dan aturan triase di CekKaki.my.id disusun mengacu pada pedoman resmi berikut:</p><ul>' +
      D.references.map(function (r) {
        return '<li><strong>' + esc(r.org) + '</strong> — <a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.title) + '</a></li>';
      }).join('') + '</ul></div>';
  }

  /* =========================================================
   *  HALAMAN: CEK KAKI (3 langkah + hasil)
   * ======================================================= */
  function newCek() {
    return { step: 1, answers: {}, missing: [], skin: [], skinError: false, iptt: [false, false, false, false, false, false], ipttDone: false, photoDecision: '', result: null };
  }
  var cek = newCek();

  /* Alur Cek Kaki: 1) foto kaki (opsional) -> 2) ceklis 1 halaman
   * (Blok 1: tanda darurat & luka; Blok 2: riwayat & faktor risiko) -> hasil gabungan. */
  var STEP_NAMES = ['Foto kaki (opsional)', 'Ceklis singkat'];
  function stepper(cur) {
    var n = STEP_NAMES.length;
    return '<div class="stepper stepper--' + n + '" aria-label="Langkah ' + cur + ' dari ' + n + '">' +
      '<div class="stepper__bar"><span style="width:' + Math.round(cur / n * 100) + '%"></span></div>' +
      '<ol class="stepper__steps">' + STEP_NAMES.map(function (nm, i) {
        var st = i + 1 < cur ? 'is-done' : (i + 1 === cur ? 'is-current' : '');
        return '<li class="' + st + '"' + (i + 1 === cur ? ' aria-current="step"' : '') + '><span>' + (i + 1 < cur ? ic('check') : (i + 1)) + '</span>' + nm + '</li>';
      }).join('') + '</ol></div>';
  }

  function renderCek(r) {
    if (r && r.sub === 'hasil' && cek.result) return renderCekResult();
    if (cek.step === 'hasil' && cek.result) return renderCekResult();
    var body = cek.step === 2 ? cekChecklist() : cekPhotoStep();
    app.innerHTML = pageHead({
      badge: ic('foot') + ' Cek Kaki • ± 3 menit',
      title: 'Cek Kaki',
      sub: 'Mulai dengan foto kaki (boleh dilewati), lalu isi ceklis singkat. Warna hasil mengikuti tingkat kehati-hatian tertinggi dari jawaban dan foto.'
    }) + '<div class="container section narrow">' + stepper(cek.step === 2 ? 2 : 1) + body + '</div>';
    if (cek.step !== 2 && photoState.status === 'done' && photoState.result) mountPhotoCanvas();
    // muat model sejak halaman foto dibuka, supaya saat foto dipilih analisis bisa langsung jalan
    if (cek.step === 1 && photoState.status !== 'done' && window.CekUlkus) setTimeout(function () { window.CekUlkus.loadModel().catch(function () { /* dicoba lagi saat analisis */ }); }, 300);
  }

  function yesNo(q, num, extraCls) {
    var miss = cek.missing.indexOf(q.id) > -1;
    var thumb = q.photo ? photoFig(q.photo, '', 'rphoto--thumb') : '';
    return '<fieldset class="q q--yn' + (miss ? ' is-missing' : '') + (extraCls ? ' ' + extraCls : '') + '" id="q-' + q.id + '">' +
      '<legend><span class="q__num">' + num + '</span><span>' + esc(q.q) + '</span></legend>' +
      (thumb ? '<details class="q__example"><summary>' + ic('image') + ' Lihat contoh foto</summary>' + thumb + '</details>' : '') +
      '<div class="options options--2">' + radio(q.id, 'ya', 'Ya', cek.answers[q.id] === 'ya') + radio(q.id, 'tidak', 'Tidak', cek.answers[q.id] === 'tidak') + '</div>' +
      '<p class="q__error">' + ic('alert-circle') + ' Mohon pilih Ya atau Tidak.</p></fieldset>';
  }

  /* Pertanyaan cabang hanya tampil (dan wajib) bila induknya dijawab "Ya" */
  function followShown(q) {
    var a = cek.answers;
    if (q === D.feverQuestion) return q.showIf.some(function (id) { return a[id] === 'ya'; });
    var parent = D.dangerQuestions.filter(function (p) { return p.follow === q; })[0];
    return parent ? a[parent.id] === 'ya' : true;
  }
  /* Semua pertanyaan Blok 1 yang sedang berlaku, termasuk cabang yang tampil */
  function activeBlock1() {
    var a = cek.answers, list = [];
    D.dangerQuestions.forEach(function (q) {
      list.push(q);
      if (q.follow && a[q.id] === 'ya') list.push(q.follow);
    });
    if (followShown(D.feverQuestion)) list.push(D.feverQuestion);
    list.push(D.woundQuestion);
    return list;
  }
  /* Tanda bahaya yang membuat hasil MERAH */
  function emergencySigns() {
    var a = cek.answers, out = [];
    D.dangerQuestions.forEach(function (q) {
      if (q.merah && a[q.id] === 'ya') out.push(stripTags(q.q).replace(/\?$/, ''));
      if (q.follow && a[q.id] === 'ya' && q.follow.merahIf.indexOf(a[q.follow.id]) > -1)
        out.push(a[q.follow.id] === 'ragu' ? 'Bengkak-merah-panas, tidak yakin apakah kemerahannya meluas' : 'Kemerahan di kaki makin meluas / lebih dari ±2 cm');
    });
    var f = D.feverQuestion;
    if (followShown(f) && f.merahIf.indexOf(a[f.id]) > -1) out.push('Tanda infeksi di kaki disertai demam / menggigil / lemas');
    return out;
  }
  function anyDanger() { return emergencySigns().length > 0; }
  /* Tanda infeksi lokal (minimal ORANYE) */
  function infectionSigns() {
    var a = cek.answers, out = [];
    if (a.nanah === 'ya') out.push('Ada nanah, cairan keruh, atau bau busuk');
    if (a.merahPanas === 'ya') out.push('Kaki bengkak, merah, dan terasa panas');
    return out;
  }
  /* Pertanyaan demam ditanyakan sekali, tepat di bawah induk pertama yang dijawab "Ya" (2a atau 3b) */
  function feverAt() {
    var a = cek.answers;
    return D.feverQuestion.showIf.filter(function (id) { return a[id] === 'ya'; })[0] || '';
  }
  function followQ(q, num, at) {
    var miss = cek.missing.indexOf(q.id) > -1, a = cek.answers;
    var shown = at ? feverAt() === at : followShown(q);
    return '<fieldset class="q q--follow' + (miss ? ' is-missing' : '') + '" id="q-' + q.id + (at ? '-' + at : '') + '" data-q="' + q.id + '"' + (at ? ' data-at="' + at + '"' : '') + (shown ? '' : ' hidden') + '>' +
      '<legend><span class="q__num">' + num + '</span><span>' + esc(q.q) + '</span></legend>' +
      '<div class="options' + (q.options.length === 2 ? ' options--2' : ' options--3') + '">' + q.options.map(function (o) { return radio(q.id, o[0], o[1], a[q.id] === o[0]); }).join('') + '</div>' +
      '<p class="q__error">' + ic('alert-circle') + ' Mohon pilih salah satu jawaban.</p></fieldset>';
  }
  /* Saat jawaban induk berubah: tampilkan/sembunyikan cabang; jawaban cabang yang disembunyikan dihapus */
  function syncFollowups(scopeEl) {
    var a = cek.answers;
    D.dangerQuestions.forEach(function (q) {
      if (!q.follow) return;
      var el = document.getElementById('q-' + q.follow.id), on = a[q.id] === 'ya';
      if (el) el.hidden = !on;
      if (!on && a[q.follow.id]) { delete a[q.follow.id]; Array.prototype.forEach.call(scopeEl.querySelectorAll('input[name="' + q.follow.id + '"]'), function (i) { i.checked = false; }); }
    });
    var f = D.feverQuestion, at = feverAt();
    Array.prototype.forEach.call(scopeEl.querySelectorAll('[data-q="' + f.id + '"]'), function (el) {
      var on = el.getAttribute('data-at') === at;
      el.hidden = !on;
      // jawaban demam ikut pindah ke salinan yang sedang tampil
      Array.prototype.forEach.call(el.querySelectorAll('input'), function (i) { i.checked = on && a[f.id] === i.value; });
    });
    if (!at && a[f.id]) delete a[f.id];
  }
  function dangerNow() {
    return '<div class="alert alert--error danger-now" id="danger-now" role="alert"' + (anyDanger() ? '' : ' hidden') + '>' + ic('alert-triangle') +
      '<div><strong>Ada tanda bahaya — segera ke IGD atau telepon 119.</strong> ' +
      'Anda bisa langsung melihat hasil; pertanyaan lain boleh dilewati. ' +
      (photoState.status === 'done' ? 'Foto Anda ikut dilampirkan untuk dokter.' : 'Foto kaki tetap bisa ditambahkan di halaman hasil sebagai dokumentasi untuk dokter.') +
      '<div class="danger-now__btns"><a class="btn btn-danger" href="tel:119" data-track="call119">' + ic('phone') + ' Telepon 119</a>' +
      '<button type="button" class="btn btn-outline" data-action="cek-next">Lihat hasil sekarang ' + ic('arrow-right') + '</button></div></div></div>';
  }

  function cekChecklist() {
    var role = getRole();
    var ph = photoState.status === 'done' && photoState.result ? photoVerdict(photoState.result) : '';
    return '<div class="role-inline" role="group" aria-label="Kaki siapa yang diperiksa"><span>Yang diperiksa:</span>' +
        D.roles.map(function (r) {
          return '<button type="button" class="pill pill--sm' + (r.id === role ? ' is-active' : '') + '" data-action="set-role" data-role="' + r.id + '" aria-pressed="' + (r.id === role) + '">' + ic(r.icon) + ' ' + esc(r.label) + '</button>';
        }).join('') + '</div>' +
      (ph ? '<p class="photo-chip">' + ic('camera') + '<span>Foto sudah dianalisis: <strong>' + esc(SEV[ph].label.replace('Foto: ', '')) + '</strong>. Hasilnya digabung dengan jawaban di bawah.</span></p>' : '') +
      '<div class="card form-card">' +
      '<h2 class="h3">' + ic('alert-triangle') + ' Blok 1: Tanda darurat & luka terlihat</h2>' +
      '<p class="muted">Lihat kedua kaki di tempat terang — telapak, tumit, sela jari, dan punggung kaki.</p>' +
      '<form data-scope="cek1" novalidate onsubmit="return false">' +
        D.dangerQuestions.map(function (q, i) {
          var n = i + 1, sub = 'a', h = yesNo(q, n, 'q--danger');
          if (q.follow) { h += followQ(q.follow, n + sub); sub = 'b'; }
          if (D.feverQuestion.showIf.indexOf(q.id) > -1) h += followQ(D.feverQuestion, n + sub, q.id);
          return h;
        }).join('') +
        dangerNow() +
        yesNo(D.woundQuestion, D.dangerQuestions.length + 1, 'q--wound') +
      '</form></div>' +
      cekBlock2() +
      '<div class="wizard-nav"><button type="button" class="btn btn-ghost" data-action="cek-back">' + ic('arrow-left') + ' Kembali ke foto</button>' +
      '<button type="button" class="btn btn-primary" data-action="cek-next">Lihat hasil ' + ic('arrow-right') + '</button></div>';
  }

  function ipttStatus() {
    var n = cek.iptt.filter(Boolean).length;
    return '<div class="iptt__status ' + (n >= 2 ? 'is-bad' : 'is-ok') + '" id="iptt-status" aria-live="polite">' +
      ic(n >= 2 ? 'alert-triangle' : 'check-circle') + '<span><strong>' + n + ' dari 6</strong> titik tidak terasa — ' +
      (n >= 2 ? 'ada tanda gangguan rasa (mati rasa).' : 'rasa sentuhan dalam batas normal.') + '</span></div>';
  }

  function cekBlock2() {
    var a = cek.answers;
    return '<div class="card form-card">' +
      '<h2 class="h3">' + ic('foot') + ' Blok 2: Riwayat & faktor risiko</h2>' +
      '<form data-scope="cek2" novalidate onsubmit="return false">' +
        D.riskQuestions.map(function (q, i) {
          var miss = cek.missing.indexOf(q.id) > -1;
          return '<fieldset class="q' + (miss ? ' is-missing' : '') + '" id="q-' + q.id + '"><legend><span class="q__num">' + (i + 1) + '</span><span>' + esc(q.q) + '</span></legend>' +
            '<div class="options' + (q.options.length === 2 ? ' options--2' : ' options--3') + '">' + q.options.map(function (o) { return radio(q.id, o[0], o[1], a[q.id] === o[0]); }).join('') + '</div>' +
            '<p class="q__error">' + ic('alert-circle') + ' Mohon pilih salah satu jawaban.</p></fieldset>';
        }).join('') +
        '<fieldset class="q" id="q-skin"><legend><span class="q__num">3</span><span>Apakah Anda melihat salah satu kondisi berikut? Centang semua yang ada.</span></legend>' +
          '<div class="skin-wrap' + (cek.skinError ? ' is-missing' : '') + '">' +
          '<div class="skin-grid">' + D.skinItems.filter(function (v) { return v.id !== 'normal'; }).map(function (v) {
            var on = cek.skin.indexOf(v.id) > -1;
            var p = v.photo && D.photos[v.photo];
            var src = v.img || (p && p.src), pos = v.img ? v.pos : (p && p.pos);
            return '<label class="scard' + (on ? ' is-checked' : '') + '">' +
              '<input type="checkbox" name="skin" value="' + v.id + '"' + (on ? ' checked' : '') + '>' +
              (src ? '<span class="scard__img"><img src="' + esc(src) + '" alt="Contoh ' + esc(v.title.toLowerCase()) + '" loading="lazy"' + (pos ? ' style="object-position:' + esc(pos) + '"' : '') + '></span>'
                 : '<span class="scard__img scard__img--none">' + ic('eye') + '</span>') +
              '<span class="scard__text"><strong>' + esc(v.title) + '</strong><small>' + esc(v.desc) + '</small></span>' +
              '<span class="scard__check" aria-hidden="true">' + ic('check') + '</span></label>';
          }).join('') + '</div>' +
          D.skinItems.filter(function (v) { return v.id === 'normal'; }).map(function (v) {
            var on = cek.skin.indexOf(v.id) > -1;
            return '<p class="skin-or"><span>atau</span></p>' +
              '<label class="scard scard--normal' + (on ? ' is-checked' : '') + '">' +
              '<input type="checkbox" name="skin" value="' + v.id + '"' + (on ? ' checked' : '') + '>' +
              '<span class="scard__ok" aria-hidden="true">' + ic('check-circle') + '</span>' +
              '<span class="scard__text"><strong>' + esc(v.title) + '</strong><small>' + esc(v.desc) + '</small></span>' +
              '<span class="scard__check" aria-hidden="true">' + ic('check') + '</span></label>';
          }).join('') + '</div>' +
          '<p class="q__error q__error--block"' + (cek.skinError ? '' : ' hidden') + ' id="skin-error">' + ic('alert-circle') + ' Centang minimal satu (pilih "Tidak ada semua di atas" bila kulit tampak baik).</p>' +
          '<p class="small muted">Foto hanya contoh; kondisi tiap orang bisa terlihat berbeda.</p>' +
        '</fieldset>' +
      '</form>' +
      '<details class="iptt-box"' + (cek.ipttDone ? ' open' : '') + '><summary>' + ic('hand') + '<span><strong>Tes sentuhan 1 menit (opsional)</strong><small>Butuh bantuan 1 orang. Menilai apakah ujung jari kaki mati rasa.</small></span>' + ic('chevron-down', 'iptt-box__chev') + '</summary>' +
        '<div class="iptt-box__body"><ol class="guide-list">' + D.ipttGuide.map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ol>' +
        '<div class="iptt"><figure class="iptt__figure">' + ipttSvg(true) + '<figcaption>Ketuk nomor yang TIDAK terasa.</figcaption></figure>' +
          '<div class="iptt__controls"><div class="toe-grid">' + D.ipttPoints.map(function (p, i) {
            var numb = cek.iptt[i];
            return '<button type="button" class="toe-btn' + (numb ? ' is-numb' : '') + '" data-action="toggle-toe" data-idx="' + i + '" aria-pressed="' + numb + '">' +
              '<span class="toe-btn__num">' + (i + 1) + '</span><span class="toe-btn__text"><strong>' + p.label + '</strong><small>' + (numb ? 'Tidak terasa' : 'Terasa') + '</small></span>' + ic(numb ? 'x' : 'check', 'toe-btn__ic') + '</button>';
          }).join('') + '</div>' + ipttStatus() +
          '<label class="check check--inline' + (cek.ipttDone ? ' is-checked' : '') + '"><input type="checkbox" data-iptt-done' + (cek.ipttDone ? ' checked' : '') + '><span class="check__box" aria-hidden="true">' + ic('check') + '</span><span>Tes sudah dilakukan — pakai hasil ini</span></label>' +
        '</div></div></div></details>' +
      '</div>';
  }

  function updateIpttUI() {
    var n = cek.iptt;
    Array.prototype.forEach.call(app.querySelectorAll('.toe-btn'), function (b) {
      var i = +b.getAttribute('data-idx');
      b.classList.toggle('is-numb', n[i]);
      b.setAttribute('aria-pressed', String(n[i]));
      b.querySelector('small').textContent = n[i] ? 'Tidak terasa' : 'Terasa';
      var old = b.querySelector('.toe-btn__ic');
      if (old) old.outerHTML = ic(n[i] ? 'x' : 'check', 'toe-btn__ic');
    });
    Array.prototype.forEach.call(app.querySelectorAll('.toe-pt'), function (g) { g.classList.toggle('is-numb', n[+g.getAttribute('data-idx')]); });
    var st = document.getElementById('iptt-status');
    if (st) st.outerHTML = ipttStatus();
  }

  function photoGuide() {
    return '<figure class="guide-fig"><img src="assets/img/ilustrasi/panduan-foto.jpg" alt="Contoh cara memotret: kaki di atas kain polos, cahaya terang, HP dipegang dua tangan sekitar 30 cm di atas kaki" loading="lazy" width="960" height="639">' +
      '<figcaption>Contoh: cahaya terang, alas polos, HP dipegang dua tangan ±30 cm dari kaki.</figcaption></figure>' +
      '<ul class="tips-grid">' + D.photoSteps.map(function (s) {
      return '<li>' + ic(s.icon) + '<span><strong>' + s.title + '</strong> — ' + s.text + '</span></li>';
    }).join('') + '</ul>';
  }

  function cekPhotoStep() {
    var s = photoState, inner, done = s.status === 'done' && s.result;
    if (s.status === 'loading') return photoLoading();
    if (done) {
      inner = '<p class="photo-chip">' + ic('info') + '<span>Hasil foto ini belum kesimpulan akhir — akan <strong>digabung dengan jawaban ceklis</strong> di langkah berikutnya.</span></p>' +
        photoResultHtml(s.result);
    } else {
      inner = (s.status === 'error' ? '<div class="alert alert--error" role="alert">' + ic('alert-circle') + '<span>' + esc(s.error) + '</span></div>' : '') +
        '<div class="card photo-intro"><div class="photo-intro__visual" aria-hidden="true">' + ic('camera') + '</div>' +
        '<h2 class="h3">Langkah 1: Foto kaki (opsional)</h2>' +
        '<p class="muted">Komputer akan menandai area yang mirip luka. Foto <strong>tidak dikirim ke mana pun</strong> — dianalisis langsung di HP ini. Setelah itu Anda mengisi ceklis singkat; warna akhir mengikuti yang <strong>paling berhati-hati</strong> antara jawaban dan foto.</p>' +
        photoInputs() +
        '<button type="button" class="btn btn-ghost btn-lg" data-action="cek-skip-photo">Lewati foto, isi ceklis ' + ic('arrow-right') + '</button></div>' +
        '<div class="card"><h2 class="h3">' + ic('sun') + ' Panduan memotret</h2>' + photoGuide() +
        '<p class="small muted">Sistem memeriksa otomatis apakah foto terlalu gelap, terlalu terang, atau buram. Jika ya, hasilnya “foto kurang jelas”, foto tidak dipakai untuk menentukan warna, dan Anda diminta memotret ulang.</p></div>';
    }
    return inner + '<div class="wizard-nav">' +
      (done ? '<button type="button" class="btn btn-ghost" data-action="cek-photo-clear">' + ic('trash') + ' Hapus foto</button>' +
        '<button type="button" class="btn btn-primary" data-action="cek-skip-photo">Lanjut ke ceklis ' + ic('arrow-right') + '</button>'
        : '<a class="btn btn-ghost" href="#/">' + ic('arrow-left') + ' Beranda</a>') + '</div>';
  }

  /* ---------- Logika triase ---------- */
  /* Dua sumbu yang tidak saling menimpa:
   *  Sumbu A (kuesioner) = risiko dasar & gejala -> hijau/kuning/oranye/merah.
   *  Sumbu B (foto AI)   = temuan visual saat ini -> aman/ragu/luka (atau tidak ada / kurang jelas).
   *  Warna akhir = sel matriks D.evalMatrix, tidak pernah lebih rendah dari Sumbu A. */
  var LV_RANK = { hijau: 0, kuning: 1, oranye: 2, merah: 3 };
  var LV_NAME = { hijau: 'HIJAU', kuning: 'KUNING', oranye: 'ORANYE', merah: 'MERAH' };
  var COL_INFO = {
    none: { label: 'Tidak ada foto', tone: '' },
    kurang_jelas: { label: 'Foto kurang jelas', tone: '' },
    aman: { label: 'Tampak aman', tone: 'rendah' },
    ragu: { label: 'Meragukan', tone: 'sedang' },
    luka: { label: 'Terindikasi luka', tone: 'tinggi' }
  };
  function photoCol(ph) {
    if (!ph) return 'none';
    if (ph.verdict === 'kurang_jelas') return 'kurang_jelas';
    if (ph.verdict === 'ragu') return 'ragu';
    if (ph.verdict === 'normal') return 'aman';
    return 'luka';                                   // biasa / parah
  }

  /* ---------- Kalimat & langkah hasil disusun dari jawaban + foto ---------- */
  var SKIN_SHORT = { kalus: 'kapalan tebal', retak: 'kulit kering/pecah-pecah', lepuh: 'lepuh', merah: 'kemerahan menetap', bentuk: 'bentuk kaki berubah' };
  var SKIN_TIP = {
    kalus: '<strong>Kapalan:</strong> jangan dipotong atau disilet sendiri — minta tenaga kesehatan menipiskannya.',
    retak: '<strong>Kulit pecah:</strong> oleskan pelembap di telapak dan tumit setiap hari (jangan di sela jari).',
    lepuh: '<strong>Lepuh:</strong> jangan dipecahkan; tutup kasa kering dan ganti alas kaki yang menggesek.',
    merah: '<strong>Kemerahan menetap:</strong> ganti alas kaki yang sempit atau menekan.',
    bentuk: '<strong>Bentuk kaki berubah:</strong> minta saran alas kaki khusus agar tidak ada titik tekan.'
  };
  function joinId(list) {
    if (list.length <= 1) return list.join('');
    return list.slice(0, -1).join(', ') + ' dan ' + list[list.length - 1];
  }
  function riskFactors(a, lops, skin) {
    var f = [];
    if (a.riwayat === 'ya') f.push('pernah luka kaki/amputasi');
    if (a.kebas === 'sering') f.push('sering kesemutan/baal');
    if (lops) f.push('tes sentuhan menunjukkan mati rasa');
    skin.forEach(function (id) { if (SKIN_SHORT[id]) f.push(SKIN_SHORT[id]); });
    return f;
  }
  function composeAdvice(c) {
    var a = c.a, lead, todo, acts = [];
    var meluas = a.merahPanas === 'ya' && (a.meluas === 'ya' || a.meluas === 'ragu');
    var demam = (a.nanah === 'ya' || a.merahPanas === 'ya') && a.demam === 'ya';
    var hitam = a.hitam === 'ya';
    var infek = []; if (a.nanah === 'ya') infek.push('nanah/bau'); if (a.merahPanas === 'ya') infek.push('bengkak-merah-panas');
    var photoDriven = !c.luka && (c.colEff === 'luka' || c.colEff === 'ragu');
    var rf = riskFactors(a, c.lops, c.skin);

    /* 1. kalimat utama */
    if (c.level === 'merah') {
      var sg = [];
      if (hitam) sg.push('kulit/jari kaki menghitam');
      if (meluas) sg.push(a.meluas === 'ragu' ? 'kemerahan yang mungkin meluas' : 'kemerahan yang makin meluas');
      if (demam) sg.push('tanda infeksi disertai demam');
      if (sg.length > 1) lead = 'Ada beberapa tanda bahaya: ' + joinId(sg) + '.';
      else if (hitam) lead = 'Ada kulit atau jari kaki yang menghitam/kebiruan — tanda jaringan mulai mati.';
      else if (meluas) lead = a.meluas === 'ragu' ? 'Kaki bengkak-merah-panas dan belum pasti apakah kemerahannya meluas — anggap sebagai infeksi yang menjalar.' : 'Kemerahan di kaki makin meluas — tanda infeksi sedang menjalar.';
      else lead = 'Ada tanda infeksi di kaki disertai demam — infeksi bisa sudah menyebar ke tubuh.';
      todo = 'Segera ke IGD rumah sakit SEKARANG.';
    } else if (c.level === 'oranye') {
      if (c.luka && infek.length) lead = 'Ada luka terbuka dengan tanda infeksi (' + joinId(infek) + '), tanpa demam.';
      else if (c.luka) lead = c.col === 'luka' ? 'Ada luka terbuka di kaki, dan foto juga menunjukkan area yang mirip luka.' : 'Ada luka terbuka di kaki.';
      else if (infek.length) lead = 'Ada tanda infeksi di kaki (' + joinId(infek) + '), tanpa demam' + (a.merahPanas === 'ya' ? ' dan tanpa kemerahan meluas' : '') + '.';
      else if (c.colEff === 'luka') lead = 'Foto menunjukkan area yang menyerupai luka, walau Anda tidak melaporkan luka' + (rf.length ? ', dan kaki Anda berisiko (' + joinId(rf) + ')' : '') + '.';
      else lead = 'Foto memperlihatkan area yang perlu dipastikan, dan kaki Anda berisiko (' + joinId(rf) + ').';
      todo = c.base === 'kuning' && c.colEff === 'ragu' ? 'Periksakan ke Puskesmas dalam 1–3 hari, dan foto ulang.' : 'Periksakan ke Puskesmas atau rumah sakit hari ini, paling lambat dalam 24 jam.';
    } else if (c.level === 'kuning') {
      if (photoDriven) { lead = 'Jawaban Anda tidak menunjukkan risiko, tetapi foto memperlihatkan area yang perlu dipastikan.'; todo = 'Periksa langsung atau foto ulang; jika ragu, tunjukkan ke Puskesmas dalam 1 minggu.'; }
      else { lead = 'Kaki Anda berisiko terluka karena ' + joinId(rf) + (c.col === 'aman' ? ', walau foto saat ini tampak baik' : '') + '.'; todo = 'Periksakan ke Puskesmas dalam 1 minggu.'; }
    } else {
      lead = 'Tidak ditemukan luka maupun faktor risiko utama' + (c.col === 'aman' ? ', dan foto kaki tampak aman.' : '.');
      todo = 'Pertahankan perawatan kaki harian!';
    }

    /* 2. langkah — hanya yang sesuai dengan temuan */
    if (c.level === 'merah') {
      acts.push('Telepon <strong>119</strong> atau minta keluarga mengantar ke <strong>IGD rumah sakit terdekat sekarang juga</strong>. Jangan menunggu besok.');
      acts.push('Jangan menapak / berjalan dengan kaki yang sakit.');
      if (hitam) acts.push('Jangan memijat, menggosok, atau mengompres panas bagian yang menghitam.');
      if (c.luka || a.nanah === 'ya') acts.push('Tutup luka dengan kasa steril kering selama perjalanan (lihat panduan di bawah).');
      if (demam) acts.push('Jika sempat, ukur suhu badan dan sampaikan kepada dokter.');
      acts.push('Bawa obat-obatan yang sedang diminum dan hasil cek gula darah terakhir.');
      if (c.col === 'luka' || c.col === 'ragu' || c.col === 'aman') acts.push('Tunjukkan foto kaki di HP ini kepada dokter.');
    } else if (c.level === 'oranye') {
      acts.push(c.base === 'kuning' && c.colEff === 'ragu'
        ? 'Periksakan kaki ke Puskesmas/dokter dalam <strong>1–3 hari</strong>. Tunjukkan foto dan ringkasan hasil ini.'
        : 'Datang ke Puskesmas, klinik, atau rumah sakit <strong>hari ini atau paling lambat besok</strong>.');
      if (photoDriven) acts.push('Hari ini, periksa langsung bagian kaki yang ditandai di foto, di tempat terang.');
      if (photoDriven && c.colEff === 'ragu') acts.push('Foto ulang lebih dekat (±20–30 cm) dengan cahaya terang.');
      if (photoDriven && c.colEff === 'luka' && c.base === 'hijau') acts.push('Waspadai: pada kaki diabetes, rasa nyeri bisa berkurang sehingga luka tidak terasa.');
      if (c.luka) acts.push('Tutup luka sesuai panduan pertolongan pertama di bawah, dan jangan menapak pada bagian yang luka.');
      if (a.nanah === 'ya') acts.push('Jangan memencet nanah atau mengoleskan salep/ramuan sendiri.');
      if (a.merahPanas === 'ya') acts.push('Tandai batas kemerahan dengan pulpen. Jika kemerahan melebar melewati tanda, langsung ke IGD.');
      if (a.kebas === 'sering' || c.lops) acts.push('Selalu pakai alas kaki yang empuk, juga di dalam rumah.');
      acts.push('<strong>Langsung ke IGD</strong> bila muncul demam/menggigil, kemerahan makin meluas, atau kulit menghitam.');
    } else if (c.level === 'kuning') {
      if (photoDriven) {
        acts.push('Periksa langsung bagian kaki yang ditandai di foto, di tempat terang.');
        acts.push('Foto ulang lebih dekat (±20–30 cm), atau tunjukkan ke petugas Puskesmas dalam 1 minggu.');
        acts.push('Jika ternyata ada luka terbuka, ulangi cek dan jawab "Ya" pada pertanyaan luka.');
      } else {
        acts.push('Periksakan kaki ke Puskesmas/dokter dalam <strong>1 minggu</strong>.');
        if (a.kebas === 'sering' || c.lops) acts.push('Minta pemeriksaan saraf (monofilamen), dan selalu pakai alas kaki yang empuk — juga di dalam rumah.');
        if (a.riwayat === 'ya') acts.push('Kaki yang pernah luka/diamputasi perlu kontrol rutin, sekitar tiap 1–3 bulan.');
        c.skin.forEach(function (id) { if (SKIN_TIP[id]) acts.push(SKIN_TIP[id]); });
      }
      acts.push('Periksa kaki <strong>setiap hari</strong>: telapak, tumit, dan sela jari (pakai cermin atau minta bantuan keluarga).');
    } else {
      acts.push('Tetap periksa kaki <strong>setiap hari</strong> sebelum tidur.');
      acts.push('Periksakan kaki ke Puskesmas minimal <strong>1 kali setahun</strong>.');
      acts.push('Jaga gula darah tetap terkontrol dan selalu pakai alas kaki yang nyaman.');
    }
    return { title: lead + ' ' + todo, actions: acts };
  }

  function computeCek() {
    var a = cek.answers, reasons = [], notes = [];
    var danger = emergencySigns(), infeksi = infectionSigns();
    var luka = a.luka === 'ya';
    var lops = cek.ipttDone && cek.iptt.filter(Boolean).length >= 2;
    var skin = cek.skin.filter(function (x) { return x !== 'normal'; });
    var ph = photoState.status === 'done' && photoState.result ? photoSummary(photoState.result) : null;

    danger.forEach(function (x) { reasons.push(x); });
    if (!danger.length) infeksi.forEach(function (x) { reasons.push(x + ' (tanpa demam' + (a.merahPanas === 'ya' ? ' dan tanpa kemerahan meluas' : '') + ')'); });
    if (luka) reasons.push('Ada luka terbuka di kaki');
    if (a.kebas === 'sering') reasons.push('Sering kesemutan / baal / rasa terbakar di kaki');
    if (lops) reasons.push(cek.iptt.filter(Boolean).length + ' dari 6 titik tes sentuhan tidak terasa');
    if (a.riwayat === 'ya') reasons.push('Pernah luka kaki diabetes atau amputasi');
    skin.forEach(function (id) { D.skinItems.forEach(function (v) { if (v.id === id) reasons.push('Ditemukan: ' + v.title.toLowerCase()); }); });

    /* Sumbu A */
    var base;
    if (danger.length) base = 'merah';
    else if (luka || infeksi.length) base = 'oranye';
    else if (a.kebas === 'sering' || lops || a.riwayat === 'ya' || skin.length) base = 'kuning';
    else base = 'hijau';
    if (base === 'hijau') reasons.push('Jawaban ceklis: tidak ada tanda bahaya, luka, maupun faktor risiko utama');

    /* Sumbu B. Bila pengguna sudah memeriksa langsung dan tidak menemukan luka,
     * temuan "luka" diturunkan menjadi "meragukan" — tidak pernah menjadi "aman". */
    var col = photoCol(ph), colEff = col;
    var checked = !luka && cek.photoDecision === 'tidak';
    if (col === 'luka' && checked) colEff = 'ragu';
    if (col !== 'none' && col !== 'kurang_jelas') reasons.push('Analisis foto (AI): ' + COL_INFO[col].label.toLowerCase() + (colEff !== col ? ' — sudah Anda periksa, tidak ditemukan luka' : ''));

    var cell = (D.evalMatrix[base] || {})[colEff] || null;
    // ORANYE karena infeksi lokal tanpa luka yang dilaporkan: teks sel "laporan luka" tidak cocok
    if (base === 'oranye' && !luka) cell = { level: 'oranye', title: D.infectionTriage.title, pre: D.infectionTriage.pre };
    var level = cell && LV_RANK[cell.level] > LV_RANK[base] ? cell.level : base;
    var t = D.triage[level];
    var adv = composeAdvice({ a: a, level: level, base: base, col: col, colEff: colEff, luka: luka, lops: lops, skin: skin });

    /* Rincian per sumber untuk "Dasar hasil ini" */
    var qReasons = reasons.filter(function (x) { return !/^Analisis foto|^Jawaban ceklis/.test(x); });
    if (!qReasons.length) qReasons = ['Tidak ada tanda bahaya, luka, maupun faktor risiko utama'];
    var aiLines = [];
    if (col === 'none') aiLines.push('Tidak ada foto yang dianalisis.');
    else if (col === 'kurang_jelas') {
      aiLines.push('Foto kurang jelas' + (ph.issues.length ? ' (' + ph.issues.join(', ') + ')' : '') + ' — tidak dipakai untuk menentukan warna.');
      if (ph.isUlcer) aiLines.push('Komputer tetap melihat area yang mirip luka — periksa langsung kaki Anda.');
    } else {
      if (col === 'aman') aiLines.push('Tidak terlihat area yang mirip luka.');
      else if (col === 'ragu') aiLines.push('Ada area yang belum bisa dipastikan luka atau bukan.');
      else aiLines.push((ph.lesions ? ph.lesions + ' area' : 'Area') + ' mirip luka, luas ±' + pct(ph.areaFrac) + ' permukaan kaki di foto' + (ph.verdict === 'parah' ? ' — tampak luas/berat' : '') + '.');
      if (!noConf(ph.verdict)) aiLines.push('Keyakinan komputer: ' + pctConf(ph.confidence) + ' (' + confWord(ph.confidence) + ').');
      if (colEff !== col) aiLines.push('Sudah Anda periksa langsung dan tidak ditemukan luka — dianggap "meragukan".');
    }

    /* Catatan silang bila kedua sumbu berbeda */
    if (LV_RANK[level] > LV_RANK[base]) {
      notes.push('Catatan silang: jawaban ceklis Anda menunjukkan ' + LV_NAME[base] + ', tetapi foto ' +
        (colEff === 'luka' ? 'menunjukkan area yang menyerupai luka' : 'memperlihatkan area yang meragukan') +
        '. Warna dinaikkan ke ' + LV_NAME[level] + ' sampai dipastikan oleh tenaga kesehatan.');
    }
    if (col === 'aman' && base !== 'hijau') {
      notes.push('Catatan silang: foto tidak menemukan luka, tetapi ' +
        (base === 'kuning' ? 'riwayat/gejala Anda tetap membuat kaki berisiko' : base === 'oranye' ? 'laporan luka Anda tetap diutamakan' : 'tanda bahaya tetap darurat') +
        '. Luka kecil, di sela jari, atau di sisi yang tidak terfoto bisa terlewat oleh komputer.');
    }
    if (col === 'kurang_jelas') {
      notes.push('Foto kurang jelas sehingga tidak dipakai untuk menentukan warna — warna mengikuti jawaban ceklis. Silakan foto ulang di tempat terang mengikuti panduan memotret.' +
        (ph.isUlcer ? ' Komputer tetap melihat area yang mirip luka, jadi periksa langsung kaki Anda.' : ''));
    }
    if (checked && col === 'luka') notes.push('Anda sudah memeriksa langsung dan tidak menemukan luka. Temuan foto dianggap “meragukan”, bukan “aman”, karena komputer tetap melihat sesuatu — minta petugas kesehatan memastikannya.');
    if (checked && col === 'ragu') notes.push('Anda sudah memeriksa langsung dan tidak menemukan luka. Area pada foto tetap perlu dipastikan petugas kesehatan, jadi warna belum diturunkan.');
    if (col === 'none' && base !== 'merah') notes.push('Hasil ini hanya berdasarkan jawaban ceklis. Menambahkan foto kaki bisa membantu menemukan luka yang belum disadari.');
    if (a.kebas === 'kadang' && level !== 'merah') notes.push('Anda kadang merasa kesemutan/baal. Sampaikan kepada tenaga kesehatan saat kontrol.');
    if (!cek.ipttDone && level !== 'merah') notes.push('Tes sentuhan belum dilakukan. Minta bantuan keluarga, atau minta pemeriksaan monofilamen di Puskesmas.');

    var allQ = activeBlock1().concat(D.riskQuestions);
    var incomplete = allQ.some(function (q) { return !a[q.id]; }) || !cek.skin.length;
    return {
      level: level, base: base, col: col, colEff: colEff, tag: cell && cell.tag || '',
      title: adv.title, when: cell && cell.when || t.when, actions: adv.actions, qReasons: qReasons, aiLines: aiLines,
      ask: !luka && base !== 'merah' && (col === 'luka' || col === 'ragu') && cek.photoDecision !== 'tidak',
      date: new Date().toISOString(), role: getRole(), answers: JSON.parse(JSON.stringify(a)),
      skin: cek.skin.slice(), ipttDone: cek.ipttDone, ipttNumb: cek.iptt.filter(Boolean).length,
      reasons: reasons, notes: notes, photo: ph, earlyExit: danger.length > 0 && incomplete
    };
  }

  /* Teks hasil: dari sel matriks bila ada, selain itu teks bawaan warna */
  function resultView(r) {
    var t = D.triage[r.level];
    return Object.assign({}, t, { title: r.title || t.title, when: r.when || t.when, actions: r.actions || t.actions });
  }

  function addHistory(res) {
    var h = store.get(K.history, []);
    if (!Array.isArray(h)) h = [];
    h.unshift({ level: res.level, date: res.date, foto: res.photo ? res.photo.verdict : '' });
    store.set(K.history, h.slice(0, 20));
  }

  function finishCek() {
    var res = computeCek();
    cek.result = res;
    cek.step = 'hasil';
    store.set(K.cek, res);
    addHistory(res);
    track('cek_kaki_selesai', { level: res.level, foto: res.photo ? res.photo.verdict : 'tidak' });
    if (location.hash !== '#/cek-kaki/hasil') location.hash = '#/cek-kaki/hasil';
    else router();
    window.scrollTo(0, 0);
  }

  /* Hitung ulang hasil yang sudah ada (konfirmasi foto / foto ditambahkan dari halaman hasil) */
  function refreshResult(msg) {
    var res = computeCek();
    cek.result = res;
    cek.step = 'hasil';
    store.set(K.cek, res);
    var h = store.get(K.history, []);
    if (Array.isArray(h) && h.length) { h[0].level = res.level; h[0].foto = res.photo ? res.photo.verdict : ''; store.set(K.history, h); }
    if (location.hash !== '#/cek-kaki/hasil') location.hash = '#/cek-kaki/hasil'; else router();
    window.scrollTo(0, 0);
    if (msg) toast(msg);
  }

  function dualBadge(r) {
    var ci = COL_INFO[r.col] || COL_INFO.none;
    var bt = D.triage[r.base];
    var phTone = r.col === 'luka' && r.photo && r.photo.verdict === 'parah' ? 'darurat' : ci.tone;
    var lbl = ci.label + (r.colEff && r.colEff !== r.col ? ' (sudah diperiksa)' : '');
    return '<section class="dual-badge" aria-label="Sumber warna hasil">' +
      '<div class="dual-badge__item risk--' + bt.tone + '"><span>' + ic('clipboard') + ' Status gejala & riwayat</span><strong><i aria-hidden="true"></i>' + LV_NAME[r.base] + '</strong></div>' +
      '<div class="dual-badge__item' + (phTone ? ' risk--' + phTone : ' is-neutral') + '"><span>' + ic('camera') + ' Analisis foto (AI)</span><strong><i aria-hidden="true"></i>' + esc(lbl) + '</strong></div>' +
      '<p class="dual-badge__sum">Warna akhir: <strong>' + LV_NAME[r.level] + '</strong> — mengikuti yang paling berhati-hati.</p>' +
    '</section>';
  }

  /* "Dasar hasil ini": kolom jawaban ceklis | kolom analisis foto, lalu kesimpulan */
  function basisHtml(r) {
    var li = function (x) { return '<li>' + ic('chevron-right') + '<span>' + esc(x) + '</span></li>'; };
    var ci = COL_INFO[r.col] || COL_INFO.none;
    var phTone = r.col === 'luka' && r.photo && r.photo.verdict === 'parah' ? 'darurat' : ci.tone;
    var cross = r.notes.filter(function (n) { return /^Catatan silang|^Foto kurang jelas|^Anda sudah memeriksa|^Hasil ini hanya/.test(n); });
    var other = r.notes.filter(function (n) { return cross.indexOf(n) < 0; });
    var sum = cross.length ? cross.map(function (n) { n = n.replace(/^Catatan silang: /, ''); return n.charAt(0).toUpperCase() + n.slice(1); })
      : [r.col === 'none' ? 'Hasil hanya berdasarkan jawaban ceklis.' : 'Jawaban ceklis dan hasil foto sejalan.'];
    return '<section class="card basis"><h2 class="h3">' + ic('list') + ' Dasar hasil ini</h2>' +
      '<div class="basis__cols">' +
        '<div class="basis__col risk--' + D.triage[r.base].tone + '"><div class="basis__head"><span>' + ic('clipboard') + ' Jawaban ceklis</span><b>' + LV_NAME[r.base] + '</b></div>' +
          '<ul class="reason-list">' + (r.qReasons || []).map(li).join('') + '</ul>' +
          (other.length ? '<div class="basis__extra">' + other.map(function (n) { return '<p>' + ic('info') + '<span>' + esc(n) + '</span></p>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="basis__col' + (phTone ? ' risk--' + phTone : ' is-neutral') + '"><div class="basis__head"><span>' + ic('camera') + ' Analisis foto (AI)</span><b>' + esc(ci.label) + '</b></div>' +
          '<ul class="reason-list">' + (r.aiLines || []).map(li).join('') + '</ul></div>' +
      '</div>' +
      '<div class="basis__sum risk--' + D.triage[r.level].tone + '"><div class="basis__head"><span>' + ic('check-circle') + ' Kesimpulan</span><b>' + LV_NAME[r.level] + (r.tag ? ' · ' + esc(r.tag) : '') + '</b></div>' +
        sum.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') +
        '<p class="small muted">Warna akhir mengikuti tingkat kehati-hatian tertinggi antara jawaban ceklis dan hasil foto. Foto tidak pernah menurunkan warna dari jawaban; foto yang kurang jelas tidak dipakai.</p></div>' +
    '</section>';
  }

  function renderCekResult() {
    var r = cek.result, t = resultView(r);
    var raised = r.base && LV_RANK[r.level] > LV_RANK[r.base];
    var needAid = r.level === 'merah' || r.level === 'oranye';
    var head = pageHead({ badge: ic('clipboard') + ' Hasil Cek Kaki', title: 'Hasil & langkah berikutnya', sub: 'Diperiksa pada ' + fmtDate(r.date) });

    var verdict = '<article class="risk-card risk--' + t.tone + '">' +
      '<header class="risk-card__head">' + ic(t.icon) + '<div><span class="risk-card__label">' + t.label + (r.tag ? ' <em class="risk-card__tag">' + esc(r.tag) + '</em>' : '') + '</span><span class="risk-card__sub">' + t.when + '</span></div></header>' +
      '<div class="risk-card__body"><h2>' + t.title + '</h2>' +
        '<h3>Yang perlu dilakukan:</h3><ol class="action-list">' + t.actions.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' +
      '</div></article>';

    var faskes = '<section class="card faskes-card risk--' + t.tone + '"><h2 class="h3">' + ic('map-pin') + ' Fasilitas kesehatan terdekat</h2>' +
      faskesButtons(r.level) +
      '<p class="small muted">Tombol peta membuka Google Maps dengan lokasi Anda. Untuk keadaan gawat, telepon 119.</p></section>';

    var isLuka = r.col === 'luka';
    var conflict = r.ask ? '<div class="card conflict" id="konfirmasi-foto">' +
      '<h2 class="h3">' + ic('alert-circle') + (isLuka ? ' Foto menandai area yang mirip luka' : ' Foto memperlihatkan area yang meragukan') + '</h2>' +
      '<p>Anda menjawab <strong>tidak ada luka terbuka</strong>, tetapi komputer ' + (isLuka ? 'melihat area yang mirip luka' : 'melihat area yang belum bisa dipastikan') + ' pada foto (lihat foto di bawah). Periksa langsung bagian itu di tempat terang.</p>' +
      '<div class="conflict__btns"><button type="button" class="btn btn-danger btn-lg" data-action="photo-confirm" data-val="ya">' + ic('check') + ' Ya, ternyata ada luka</button>' +
      '<button type="button" class="btn btn-outline btn-lg" data-action="photo-confirm" data-val="tidak">' + ic('x') + ' Sudah saya periksa, tidak ada luka</button></div>' +
      '<p class="small muted">' + (isLuka ? 'Jika memang tidak ada luka, temuan foto dianggap “meragukan” — tidak langsung “aman”, karena komputer tetap melihat sesuatu.' : 'Area yang meragukan tetap perlu dipastikan petugas kesehatan, jadi warna tidak diturunkan.') +
      ' Jika ragu, pilih “Ya” dan periksakan ke Puskesmas.</p></div>' : '';

    var addPhoto = !r.photo ? '<section class="card add-photo">' +
      '<h2 class="h3">' + ic('camera') + (r.level === 'merah' ? ' Foto untuk dokter (opsional)' : ' Tambahkan foto kaki (opsional)') + '</h2>' +
      '<p class="muted">' + (r.level === 'merah' ? 'Jangan menunda ke IGD. Jika sempat, foto kaki bisa dilampirkan sebagai dokumentasi untuk dokter. Foto tidak dikirim ke mana pun.'
        : 'Foto bisa membantu menemukan luka yang belum disadari. Hasil akan diperbarui — warna tidak akan turun karena foto.') + '</p>' +
      photoInputs('tambah') + '</section>' : '';

    var photoBlock = r.photo && photoState.status === 'done' && photoState.result ? photoResultHtml(photoState.result) : '';

    var basis = basisHtml(r);

    app.innerHTML = head + '<div class="container section">' +
      (r.earlyExit ? '<div class="alert alert--error" role="alert">' + ic('alert-triangle') + '<span><strong>Ada tanda bahaya.</strong> Hasil langsung ditampilkan agar Anda bisa segera bertindak. Pertanyaan lain dapat diisi nanti.</span></div>' : '') +
      (raised ? conflict : '') +
      (r.base ? dualBadge(r) : '') +
      '<div class="result-top">' + verdict + faskes + '</div>' +
      (raised ? '' : conflict) +
      (r.level === 'merah' ? addPhoto : '') +
      (needAid ? firstAidHtml(true) : '') +
      (r.level === 'merah' ? '' : addPhoto) +
      photoBlock + basis +
      disclaimer() +
      '<div class="action-grid action-grid--4">' +
        '<a class="btn btn-primary btn-lg" href="#/hasil">' + ic('share') + ' Ringkasan & Bagikan</a>' +
        '<button type="button" class="btn btn-wa btn-lg" data-action="share-wa">' + ic('chat') + ' Kirim ke WhatsApp</button>' +
        '<a class="btn btn-outline btn-lg" href="#/perawatan/' + (needAid ? 'luka' : 'harian') + '">' + ic('book') + ' Panduan perawatan</a>' +
        '<button type="button" class="btn btn-ghost btn-lg" data-action="cek-restart">' + ic('refresh') + ' Cek ulang</button>' +
      '</div></div>';
    if (photoBlock) mountPhotoCanvas();
  }

  /* =========================================================
   *  ANALISIS FOTO (model CNN di perangkat)
   * ======================================================= */
  var photoState = { status: 'idle', progress: 0, label: '', result: null, imgUrl: '', error: '', heat: false };

  var SEV = {
    normal: { tone: 'rendah', icon: 'check-circle', label: 'Foto: tidak terlihat luka', text: 'Komputer tidak menemukan area yang mirip luka terbuka pada foto ini. Luka yang sangat kecil, di sela jari, atau di sisi yang tidak terfoto bisa terlewat.' },
    biasa: { tone: 'tinggi', icon: 'alert-circle', label: 'Foto: terlihat kemungkinan luka', text: 'Ada area pada foto yang mirip luka (ulkus) kaki diabetik. Ukurannya belum luas.' },
    parah: { tone: 'darurat', icon: 'alert-triangle', label: 'Foto: kemungkinan luka luas/berat', text: 'Area yang mirip luka tampak luas, lebih dari satu, atau ada jaringan gelap/hitam. Usahakan diperiksa tenaga kesehatan hari ini.' },
    ragu: { tone: 'sedang', icon: 'alert-circle', label: 'Foto: ada area yang meragukan', text: 'Komputer melihat area yang belum bisa dipastikan luka atau bukan. Periksa langsung kaki Anda di tempat terang, lalu foto ulang lebih dekat (±20–30 cm) dengan bagian itu di tengah foto.' },
    kurang_jelas: { tone: 'sedang', icon: 'camera', label: 'Foto kurang jelas', text: 'Foto belum cukup jelas untuk dinilai, sehingga komputer tidak memberi kesimpulan. Silakan foto ulang mengikuti panduan memotret.' }
  };

  function qualityIssues(res) {
    var q = [];
    if (!res.roiFound) q.push('kaki/kulit kurang terlihat');
    if (res.brightness < 55) q.push('terlalu gelap');
    if (res.brightness > 225) q.push('terlalu terang');
    if (res.sharpness < 25) q.push('buram');
    return q;
  }
  function photoVerdict(res) {
    if (qualityIssues(res).length) return 'kurang_jelas';
    if (res.isUncertain) return 'ragu';                       // skor di zona ragu (ulkus.js: thr..thrUlcer)
    return SEV[res.severity] ? res.severity : 'kurang_jelas';  // status tak dikenal -> jangan beri kesimpulan
  }
  function noConf(v) { return v === 'kurang_jelas' || v === 'ragu'; }
  function photoSummary(res) {
    var v = photoVerdict(res);
    return { verdict: v, isUlcer: !!res.isUlcer && res.roiFound, confidence: res.confidence, areaFrac: res.areaFrac, lesions: res.lesions, issues: qualityIssues(res) };
  }

  function confWord(c) { return c >= 0.85 ? 'tinggi' : c >= 0.65 ? 'sedang' : 'rendah'; }
  function posWord(b) {
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var v = cy < 0.34 ? 'atas' : cy > 0.66 ? 'bawah' : 'tengah';
    var h = cx < 0.34 ? 'kiri' : cx > 0.66 ? 'kanan' : 'tengah';
    return v === 'tengah' && h === 'tengah' ? 'bagian tengah foto' : 'bagian ' + (v === h ? v : v + (h === 'tengah' ? '' : '-' + h)) + ' foto';
  }
  function pct(v, d) { return (v * 100).toFixed(d == null ? 0 : d).replace('.', ',') + '%'; }
  function pctConf(v) { return pct(Math.min(v, 0.99)); } // tampilan awam: jangan pernah klaim 100%

  function loadScript(src, globalName) {
    return new Promise(function (resolve, reject) {
      if (window[globalName]) return resolve(window[globalName]);
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { window[globalName] ? resolve(window[globalName]) : reject(new Error('kosong')); };
      s.onerror = function () { reject(new Error('Gagal memuat ' + src)); };
      document.head.appendChild(s);
    });
  }

  function photoInputs(compact) {
    var add = compact === 'tambah';
    return '<div class="photo-pick' + (compact ? ' photo-pick--inline' : '') + '">' +
      '<label class="btn btn-primary btn-lg photo-pick__btn">' + ic('camera') + (add ? ' Ambil foto' : compact ? ' Foto ulang' : ' Ambil foto dengan kamera') +
        '<input type="file" accept="image/*" capture="environment" data-photo-input class="sr-only"></label>' +
      '<label class="btn btn-outline btn-lg photo-pick__btn">' + ic('upload') + (add ? ' Unggah dari galeri' : compact ? ' Unggah foto lain' : ' Unggah dari galeri') +
        '<input type="file" accept="image/*" data-photo-input class="sr-only"></label>' +
      '</div>';
  }

  function photoLoading() {
    var s = photoState;
    return '<div class="card photo-loading" aria-busy="true">' +
      (s.imgUrl ? '<img class="photo-loading__img" src="' + s.imgUrl + '" alt="Foto yang sedang dianalisis">' : '') +
      '<div class="photo-loading__scan" aria-hidden="true"></div>' +
      '<p class="photo-loading__label" id="ph-label" aria-live="polite">' + esc(s.label || 'Memuat model') + '…</p>' +
      '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + s.progress + '"><span id="ph-bar" style="width:' + s.progress + '%"></span></div>' +
      '<p class="small muted">Semua proses berjalan di perangkat ini. Biasanya 2–10 detik.</p></div>';
  }

  function photoResultHtml(res) {
    var v = photoVerdict(res), c = SEV[v], issues = qualityIssues(res);
    var showBoxes = res.isUlcer && res.roiFound;
    var conf = noConf(v) ? '' : '<div class="conf"><div class="conf__head"><span>Keyakinan komputer</span><strong>' + pctConf(res.confidence) + ' <small>(' + confWord(res.confidence) + ')</small></strong></div>' +
      '<div class="conf__bar conf--' + confWord(res.confidence) + '"><span style="width:' + Math.round(Math.min(res.confidence, 0.99) * 100) + '%"></span></div></div>';
    return '<section class="card photo-card risk--' + c.tone + '" id="hasil-foto">' +
      '<div class="photo-card__head">' + ic(c.icon) + '<div><h2 class="h3">' + c.label + '</h2><p>' + c.text + '</p></div></div>' +
      (issues.length ? '<div class="alert alert--warn">' + ic('camera') + '<span><strong>Masalah foto:</strong> ' + esc(issues.join(', ')) + '. ' +
        (showBoxes ? 'Komputer tetap melihat area yang mirip luka — periksa langsung kaki Anda. ' : '') + 'Foto ulang di tempat terang, jarak ±30 cm, dan tahan HP agar tidak bergerak.</span></div>' : '') +
      conf +
      '<div class="photo-view"><div class="photo-view__head"><h3 class="h4">' + (showBoxes ? 'Lokasi yang ditandai' : 'Foto yang dianalisis') + '</h3>' +
        (showBoxes ? '<label class="switch"><input type="checkbox" data-photo-heat' + (photoState.heat ? ' checked' : '') + '><span class="switch__track" aria-hidden="true"></span><span>Peta panas</span></label>' : '') + '</div>' +
        '<div class="photo-view__canvas" id="ph-canvas"></div>' +
        (showBoxes ? '<ul class="lesion-list">' + res.boxes.map(function (b, i) { return '<li><span class="lesion-num">' + (i + 1) + '</span><span>Area ' + (i + 1) + ' di ' + posWord(b) + '</span></li>'; }).join('') + '</ul>' +
          '<p class="small muted">Kotak merah bernomor = area yang mirip luka. Perkiraan luas ±' + pct(res.areaFrac) + ' dari permukaan kaki di foto.</p>' : '') +
      '</div>' +
      '<div class="action-grid">' + photoInputs(true) + '</div>' +
      '<p class="small muted">Perkiraan komputer (akurasi model pada data uji ±' + (res.valAcc ? pct(res.valAcc) : '—') + ', bukan 100%). <a class="link-inline" href="#/tentang-model">Tentang model</a></p>' +
      '</section>';
  }

  function mountPhotoCanvas() {
    var res = photoState.result, box = document.getElementById('ph-canvas');
    if (!res || !box) return;
    var showBoxes = res.isUlcer && res.roiFound;
    var cv = photoState.heat && showBoxes ? res.stages.heat : res.stages.final;
    cv.className = 'photo-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', showBoxes ? 'Foto kaki dengan ' + res.lesions + ' area mirip luka ditandai kotak merah' : 'Foto kaki yang dianalisis');
    box.innerHTML = '';
    box.appendChild(cv);
  }

  function handlePhotoFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(file.name || '')) {
      photoState = { status: 'error', error: 'File yang dipilih bukan gambar. Pilih foto (JPG/PNG).', progress: 0, heat: false };
      return showPhotoStep();
    }
    if (file.size > 30 * 1024 * 1024) {
      photoState = { status: 'error', error: 'Ukuran foto terlalu besar (maks. 30 MB).', progress: 0, heat: false };
      return showPhotoStep();
    }
    if (photoState.imgUrl) { try { URL.revokeObjectURL(photoState.imgUrl); } catch (e) { /* */ } }
    var url = URL.createObjectURL(file);
    var from = cek.step === 'hasil' && cek.result ? 'hasil' : 'cek';   // foto dari halaman hasil -> hasil diperbarui
    photoState = { status: 'loading', progress: 2, label: 'Membuka foto', result: null, imgUrl: url, error: '', heat: false, from: from };
    cek.photoDecision = '';
    showPhotoStep();
    var img = new Image();
    img.onload = function () { runAnalysis(img); };
    img.onerror = function () {
      photoState = { status: 'error', error: 'Foto tidak bisa dibuka. Coba format JPG/PNG atau ambil ulang foto.', progress: 0, heat: false };
      showPhotoStep();
    };
    img.src = url;
  }

  /* Foto selalu dianalisis di langkah 1 Cek Kaki */
  function showPhotoStep() {
    cek.step = 1;
    if (location.hash !== '#/cek-kaki') location.hash = '#/cek-kaki'; else router();
    window.scrollTo(0, 0);
  }

  function runAnalysis(img) {
    if (!window.CekUlkus) {
      photoState.status = 'error'; photoState.error = 'Modul analisis tidak termuat. Muat ulang halaman.';
      return showPhotoStep();
    }
    var onProg = function (p, label) {
      photoState.progress = p; photoState.label = label;
      var bar = document.getElementById('ph-bar'), lb = document.getElementById('ph-label');
      if (bar) { bar.style.width = p + '%'; bar.parentNode.setAttribute('aria-valuenow', p); }
      if (lb) lb.textContent = label + '…';
    };
    onProg(3, 'Memuat model');
    var metricsP = loadScript('assets/model/metrics.js', 'CEKKAKI_METRICS').catch(function () { return null; });
    window.CekUlkus.analyze(img, onProg).then(function (res) {
      return metricsP.then(function (m) {
        if (m && m.versi === 'foto_utuh' && m.test) { var t = m.test.semua.baru_ragu_dihitung_positif; res.valAcc = (t.tp + t.tn) / t.n; }
        else if (m && m.cv && m.cv[m.best]) res.valAcc = m.cv[m.best].oof.accuracy;
        res.date = new Date().toISOString();
        photoState.status = 'done'; photoState.result = res;
        track('photo_analysis', { verdict: photoVerdict(res) });
        if (photoState.from === 'hasil' && cek.result) refreshResult('Foto ditambahkan — hasil diperbarui.');
        else { cek.step = 1; rerenderAndTop(); }
      });
    }).catch(function (e) {
      console.error(e);
      photoState.status = 'error';
      photoState.error = 'Analisis gagal: ' + (e && e.message ? e.message : 'kesalahan tidak dikenal') + '. Coba foto lain atau lewati foto.';
      showPhotoStep();
    });
  }

  /* =========================================================
   *  HALAMAN: TENTANG MODEL (proses & validasi)
   * ======================================================= */
  function renderAbout() {
    var head = pageHead({ badge: ic('cpu') + ' Untuk tenaga kesehatan & peneliti', title: 'Tentang model foto',
      sub: 'Alur analisis foto dari mentah hingga keputusan, beserta hasil training dan validasi model pada dataset DFU.' });
    app.innerHTML = head + '<div class="container section">' +
      '<p><a class="link-inline" href="#/cek-kaki">' + ic('arrow-left') + ' Kembali ke Cek Kaki</a></p>' +
      '<div id="proc-body"><div class="card"><p class="muted">Memuat data model…</p></div></div></div>';
    loadScript('assets/model/metrics.js', 'CEKKAKI_METRICS').then(function (m) {
      var el = document.getElementById('proc-body');
      if (el) { el.innerHTML = processHtml(m); mountProcessCanvases(); }
    }, function () {
      var el = document.getElementById('proc-body');
      if (el) el.innerHTML = '<div class="alert alert--error">' + ic('alert-circle') + '<span>Data metrik model belum tersedia. Jalankan training terlebih dahulu (lihat README).</span></div>';
    });
  }

  /* Bagian B & C untuk model foto utuh (Tahap C: training per foto asal, validasi & test terpisah). */
  function fotoUtuhHtml(M, n, dec) {
    var ds = M.dataset, sp = ds.split_foto_asal, sb = ds.split_berkas, lh = ds.pernah_dilihat_model_lama;
    var T = M.test, a = T.semua, b = T.belum_dilihat_model_lama;
    var ci = function (r, k) { var c = r['ik95_' + k]; return c && c[0] != null && c[0] === c[0] ? ' <span class="small muted">(IK95 ' + pct(c[0]) + '–' + pct(c[1]) + ')</span>' : ''; };
    var frac = function (x, y) { return n(x) + '/' + n(y) + ' = <strong>' + pct(y ? x / y : 0) + '</strong>'; };
    var row = function (lbl, r) {
      return '<tr><th>' + lbl + '</th><td>' + frac(r.tp, r.tp + r.fn) + ci(r, 'sens') + '</td><td>' + frac(r.tn, r.tn + r.fp) + ci(r, 'spes') + '</td></tr>';
    };
    var cmOf = function (r, cap) {
      return '<table class="cm"><caption>' + cap + '</caption>' +
        '<thead><tr><th></th><th scope="col">Prediksi: Bukan ulkus</th><th scope="col">Prediksi: Ulkus / ragu</th></tr></thead><tbody>' +
        '<tr><th scope="row">Sebenarnya: Bukan ulkus</th><td class="cm--ok">' + r.tn + '</td><td class="cm--bad">' + r.fp + '</td></tr>' +
        '<tr><th scope="row">Sebenarnya: Ulkus</th><td class="cm--bad">' + r.fn + '</td><td class="cm--ok">' + r.tp + '</td></tr></tbody></table>';
    };
    var V = M.val, vt = V.pada_thr;
    var dropT = ds.dibuang.testset_lama, dropL = ds.dibuang.label_bertentangan;

    var data = '<section class="section-block"><h2 class="section-title">' + ic('image') + ' B. Dataset & training</h2><div class="two-col">' +
      '<div class="card"><h3 class="h4">Data yang dipakai (foto kaki utuh)</h3><table class="tbl"><tbody>' +
        '<tr><th>Foto asal (sebelum augmentasi)</th><td>' + n(ds.foto_asal_awal) + ' dalam ' + n(ds.kelompok) + ' kelompok foto mirip</td></tr>' +
        '<tr><th>Dikeluarkan: mirip dengan TestSet terpisah</th><td>' + n(dropT.foto_asal) + ' foto asal</td></tr>' +
        '<tr><th>Dikeluarkan: label saling bertentangan</th><td>' + n(dropL.foto_asal) + ' foto asal</td></tr>' +
        '<tr><th>Training</th><td>' + n(sp['train/normal']) + ' normal + ' + n(sp['train/ulcer']) + ' ulkus (' + n(sb['train/normal'] + sb['train/ulcer']) + ' berkas)</td></tr>' +
        '<tr><th>Validasi (pilih model & ambang)</th><td>' + n(sp['val/normal']) + ' normal + ' + n(sp['val/ulcer']) + ' ulkus</td></tr>' +
        '<tr><th>Test (dinilai sekali, terakhir)</th><td>' + n(sp['test/normal']) + ' normal + ' + n(sp['test/ulcer']) + ' ulkus</td></tr>' +
        '<tr><th>TestSet terpisah</th><td>Tidak dipakai sama sekali untuk training/pemilihan model</td></tr>' +
      '</tbody></table><p class="small muted">Pembagian per kelompok foto asal (bukan per berkas), sehingga salinan augmentasi dan foto yang sangat mirip tidak pernah terbelah antara training, validasi, dan test.</p></div>' +
      '<div class="card"><h3 class="h4">Strategi training</h3><ol class="plain-list">' +
        '<li><strong>Pra-latih satu domain</strong> (Alzubaidi 2020): CNN menebak rotasi potongan gambar tanpa label' + (M.pretrain && M.pretrain.final_rotation_accuracy ? ' — akurasi rotasi ' + pct(M.pretrain.final_rotation_accuracy) : '') + '.</li>' +
        '<li><strong>Multiple Instance Learning</strong>: label cukup per foto (ada/tidak ada ulkus); model belajar sendiri area mana yang mencurigakan.</li>' +
        '<li><strong>Fine-tune</strong> ' + M.epochs + ' epoch (terbaik: epoch ' + M.epoch_terbaik + '), batch ' + M.batch + ', bobot kelas seimbang; tiap epoch memakai satu salinan acak per foto asal.</li>' +
        '<li><strong>Augmentasi</strong>: flip, rotasi 90°, kecerahan, kontras, warna, white balance, blur, dan area kaki diperlebar 0–15%.</li>' +
        '<li><strong>Pemilihan model & ambang hanya dari validasi</strong>: MIL vs rata-rata global (GAP) — dipilih yang spesifisitasnya tertinggi pada sensitivitas ≥ 95%.</li>' +
        '<li><strong>Kalibrasi</strong> keyakinan dengan temperature scaling (T = ' + dec(M.temperature, 2) + ').</li>' +
      '</ol></div></div></section>';

    var val = '<section class="section-block"><h2 class="section-title">' + ic('check-circle') + ' C. Hasil validasi & test</h2>' +
      '<div class="stat-row">' +
        statTile('Ulkus tertangkap (test)', pct(a.baru_ragu_dihitung_positif.tp / (a.baru_ragu_dihitung_positif.tp + a.baru_ragu_dihitung_positif.fn))) +
        statTile('Kaki normal benar (test)', pct(a.baru_ragu_dihitung_positif.tn / (a.baru_ragu_dihitung_positif.tn + a.baru_ragu_dihitung_positif.fp))) +
        statTile('Foto “meragukan” (test)', n(a.baru_ragu.normal + a.baru_ragu.ulcer) + ' / ' + n(a.n)) +
        statTile('AUC-ROC (validasi)', dec(V.auc, 3)) +
      '</div>' +
      '<div class="card"><h3 class="h4">Test: ' + n(T.n) + ' foto (' + n(T.ulcer) + ' ulkus, ' + n(T.normal) + ' normal), dinilai satu kali</h3>' +
        '<table class="tbl"><thead><tr><th>Aturan</th><th>Ulkus tertangkap (sensitivitas)</th><th>Normal benar (spesifisitas)</th></tr></thead><tbody>' +
          row('Model ini — ulkus atau meragukan = positif', a.baru_ragu_dihitung_positif) +
          row('Model ini — hanya vonis ulkus', a.baru_hanya_ulkus) +
          row('Model sebelumnya (patch, ambang 0,5)', a.lama) +
        '</tbody></table>' +
        '<p class="small muted">Semua foto ulkus di test pernah dipakai melatih model sebelumnya, sehingga sensitivitas model sebelumnya terlalu optimistis. Perbandingan yang adil: ' + n(b.n) + ' foto normal yang belum pernah dilihat model sebelumnya — model ini benar ' + frac(b.baru_ragu_dihitung_positif.tn, b.n) + ', model sebelumnya ' + frac(b.lama.tn, b.n) + '.</p></div>' +
      '<div class="two-col">' +
        '<div class="card">' + cmOf(a.baru_ragu_dihitung_positif, 'Matriks konfusi test (' + n(a.n) + ' foto)') + '</div>' +
        '<div class="card"><h3 class="h4">Kurva ROC (validasi, ' + n(V.n) + ' foto)</h3>' + rocSvg(V.roc, V.auc) +
          '<p class="small muted">Pada ambang ' + dec(vt.thr, 3) + ': sensitivitas ' + pct(vt.sens) + ', spesifisitas ' + pct(vt.spec) + '.</p></div>' +
      '</div>' +
      '<div class="card"><h3 class="h4">Rujukan metode</h3><ul class="plain-list">' +
        '<li>Alzubaidi L. dkk. (2020). DFU_QUTNet: diabetic foot ulcer classification using novel deep convolutional neural network. <em>Multimedia Tools and Applications</em>.</li>' +
        '<li>Alzubaidi L. dkk. (2020). Towards a better understanding of transfer learning for medical imaging: a case study. <em>Applied Sciences</em>.</li>' +
        '<li>Ilse M., Tomczak J., Welling M. (2018). Attention-based deep multiple instance learning. <em>ICML</em>.</li>' +
      '</ul><p class="small muted">Angka di makalah tidak bisa dibandingkan langsung karena protokol pembagian data berbeda. Model ini sengaja dibuat kecil (' + n(M.params) + ' parameter) agar berjalan di HP tanpa internet.</p></div>' +
      '</section>';
    return data + val;
  }

  function stageFig(key, cap) {
    return '<figure class="stage-fig"><div class="stage-fig__img" data-stage="' + key + '"></div><figcaption>' + cap + '</figcaption></figure>';
  }

  function processHtml(M) {
    var res = photoState.status === 'done' ? photoState.result : null;
    var FU = M.versi === 'foto_utuh';
    var best = FU ? null : M.cv[M.best], other = FU ? null : (M.cv[M.best === 'pretrained' ? 'scratch' : 'pretrained'] || null);
    var ds = M.dataset, p = FU ? null : ds.patch;
    var dec = function (v, d) { return Number(v).toFixed(d).replace('.', ','); };
    var n = function (v) { return Number(v).toLocaleString('id-ID'); };
    var v = res ? photoVerdict(res) : '';

    var steps = [
      { t: 'Input foto', i: 'camera', d: 'Foto dari kamera/galeri dibaca di browser, orientasi EXIF dikoreksi, dan diperkecil ke maks. 1600 px. Foto tidak pernah diunggah ke server.',
        live: res ? stageFig('original', 'Foto asli (' + res.size.w + '×' + res.size.h + ' px)') : '' },
      { t: 'Pra-pemrosesan & cek kualitas', i: 'sun', d: 'Diukur kecerahan rata-rata dan ketajaman (varians operator Laplacian). Foto gelap (<55), terlalu terang (>225), buram (<25), atau tanpa kaki menghasilkan status <strong>“foto kurang jelas”</strong> — tidak ada kesimpulan luka.',
        live: res ? '<dl class="kv kv--compact"><div><dt>Kecerahan</dt><dd>' + res.brightness.toFixed(0) + ' / 255</dd></div><div><dt>Ketajaman (var. Laplacian)</dt><dd>' + res.sharpness.toFixed(0) + '</dd></div><div><dt>Masalah</dt><dd>' + (qualityIssues(res).length ? esc(qualityIssues(res).join(', ')) : 'tidak ada') + '</dd></div></dl>' : '' },
      { t: 'Segmentasi kaki (ROI)', i: 'scan', d: 'Piksel kulit dideteksi dengan aturan ruang warna YCbCr (Cr 133–185, Cb 72–135), dibersihkan dengan operasi morfologi <em>closing</em>, lalu komponen terhubung terbesar dijadikan area kaki (Region of Interest).',
        live: res ? stageFig('mask', 'Masker kulit (berwarna) & kotak ROI (biru). Area kulit: ' + pct(res.skinFrac) + ' foto') : '' },
      { t: 'Normalisasi skala & intensitas', i: 'ruler', d: (FU ? 'ROI di-resize sehingga sisi terpanjang ' + M.long_side + ' px (sisi pendek minimal 224 px) — sama persis dengan ukuran saat training — lalu nilai piksel dinormalisasi ke rentang [−1, 1].'
            : 'ROI di-resize sehingga sisi terpanjang 896 px — setara skala patch 224×224 pada dataset training — lalu nilai piksel dinormalisasi ke rentang [−1, 1].'),
        live: res ? stageFig('roi', 'ROI ternormalisasi ' + res.size.nw + '×' + res.size.nh + ' px') : '' },
      { t: 'Ekstraksi fitur (CNN hibrida)', i: 'layers', d: 'CNN ringan (' + n(M.params) + ' parameter): stem konvolusi 3×3 → 4 blok hibrida berisi 4 cabang paralel (1×1, 3×3, 5×5, 3×3 dilasi-2) yang digabung, difusi konvolusi 1×1, dan dijumlahkan dengan jalur <em>residual</em> — mengikuti ide Alzubaidi dkk. (2022) dan DFU_QUTNet (2020).',
        live: res ? stageFig('features', 'Rata-rata aktivasi peta fitur (' + res.grid.w + '×' + res.grid.h + ' sel)') : '' },
      FU ? { t: 'Skor per area (Multiple Instance Learning)', i: 'scan', d: 'Setiap sel peta fitur diberi skor ulkus (konvolusi 1×1). Skor dirata-rata per jendela 7×7 sel yang digeser per sel; jendela yang kulit kakinya &lt; ' + pct(0.1) + ' diabaikan. Skor foto = jendela tertinggi, lalu dikalibrasi dengan <em>temperature scaling</em> (T = ' + dec(M.temperature, 2) + '). Model dilatih langsung dengan label foto utuh (ada/tidak ada ulkus), tanpa perlu kotak lokasi luka.',
        live: res ? stageFig('windows', res.grid.windows + ' jendela dinilai, ' + res.windowsPositive + ' positif (merah)') : '' } :
      { t: 'Klasifikasi patch (sliding window)', i: 'scan', d: 'Setiap jendela 7×7 sel (= patch 224×224 px) digeser per 32 px: Global Average Pooling → dense → softmax ber-<em>temperature scaling</em> (T = ' + Number(best.temperature).toFixed(2).replace('.', ',') + ') = probabilitas ulkus. Dihitung sekali untuk seluruh foto (fully-convolutional).',
        live: res ? stageFig('windows', res.grid.windows + ' jendela dinilai, ' + res.windowsPositive + ' positif (merah)') : '' },
      { t: 'Lokalisasi (Class Activation Map)', i: 'target', d: 'Bobot dense dikalikan ke tiap sel peta fitur (CAM, Zhou dkk. 2016) sehingga terlihat bagian foto yang paling mirip ulkus. Sel panas di dalam jendela positif membentuk area lesi; komponen terhubungnya menjadi kotak bernomor.',
        live: res ? stageFig('heat', 'Peta panas CAM: merah = mirip ulkus, biru = kulit normal') : '' },
      { t: 'Fitur jaringan (warna RYB)', i: 'droplet', d: 'Di dalam area lesi, piksel dikelompokkan dengan model warna luka Red–Yellow–Black (HSV): merah = granulasi, kuning = slough/fibrin, hitam = nekrosis.',
        live: res && res.isUlcer ? '<p>Merah ' + pct(res.tissue.merah) + ' • Kuning ' + pct(res.tissue.kuning) + ' • Hitam ' + pct(res.tissue.hitam) + '</p>' : (res ? '<p class="muted">Tidak dihitung (tidak ada lesi).</p>' : '') },
      { t: 'Keputusan foto & penggabungan dengan jawaban', i: 'check-circle', d: (FU ? 'Skor foto &lt; ' + dec(M.thr, 3) + ' = <strong>tidak tampak luka</strong>; ' + dec(M.thr, 3) + '–' + dec(M.thrUlcer, 3) + ' = <strong>meragukan</strong> (diminta cek langsung/foto ulang); ≥ ' + dec(M.thrUlcer, 3) + ' = <strong>luka</strong>. Kedua ambang dipilih dari data validasi saja (sensitivitas ≥ 95% dan spesifisitas ≥ 95%).' : '<strong>Luka</strong> jika probabilitas jendela tertinggi ≥ 0,5.') + ' Luas lesi = piksel berwarna luka di dalam sel yang ditandai CNN (ambang sel 0,7) dibagi luas kaki. <strong>Luas/berat</strong> jika luas ≥ 10%, ATAU hitam ≥ 25% lesi (luas ≥ 1%), ATAU ≥ 2 lesi dengan luas ≥ 5%. Hasil foto <strong>tidak pernah menurunkan</strong> warna triase dari jawaban gejala. Warna akhir = tingkat kehati-hatian tertinggi dari keduanya: foto <em>meragukan</em> menaikkan HIJAU→KUNING dan KUNING→ORANYE; foto <em>luka</em> menaikkan ke minimal ORANYE; foto kurang jelas tidak dipakai. Bila pengguna sudah memeriksa langsung dan tidak menemukan luka, temuan <em>luka</em> diturunkan menjadi <em>meragukan</em> (tidak pernah menjadi aman).',
        live: res ? '<p><strong>' + SEV[v].label + '</strong> — probabilitas ulkus maks. ' + pct(res.prob, 1) + ', keyakinan ' + pct(res.confidence, 1) + ', luas lesi ' + pct(res.areaFrac, 1) + ', waktu ' + (res.ms / 1000).toFixed(1).replace('.', ',') + ' detik.</p>' + stageFig('final', 'Keluaran akhir yang ditampilkan ke pengguna') : '' }
    ];

    var pipe = '<section class="section-block"><h2 class="section-title">' + ic('activity') + ' A. Alur analisis (pipeline)</h2>' +
      (res ? '<p class="muted section-sub">Ditampilkan dengan foto terakhir yang Anda analisis.</p>'
           : '<div class="alert alert--info">' + ic('info') + '<span>Analisis satu foto di langkah 1 <a class="link-inline" href="#/cek-kaki">Cek Kaki</a> untuk melihat setiap tahap diterapkan pada foto Anda.</span></div>') +
      '<ol class="pipeline">' + steps.map(function (s, i) {
        return '<li class="pipeline__step"><div class="pipeline__num">' + (i + 1) + '</div><div class="pipeline__body"><h3 class="h4">' + ic(s.i) + ' ' + s.t + '</h3><p>' + s.d + '</p>' + (s.live ? '<div class="pipeline__live">' + s.live + '</div>' : '') + '</div></li>';
      }).join('') + '</ol></section>';

    if (FU) return pipe + fotoUtuhHtml(M, n, dec) + limHtml(M, FU);
    var ab = M.ablation_prev, pj = best.per_jenis;
    var data = '<section class="section-block"><h2 class="section-title">' + ic('image') + ' B. Dataset & training</h2><div class="two-col">' +
      '<div class="card"><h3 class="h4">Data yang dipakai</h3><table class="tbl"><tbody>' +
        '<tr><th>Patch 224×224 (total file)</th><td>' + n(p.total) + '</td></tr>' +
        '<tr><th>Dikeluarkan: mirip/identik dengan TestSet</th><td>' + n(p.bocor_testset) + '</td></tr>' +
        '<tr><th>Dikeluarkan: duplikat identik</th><td>' + n(p.duplikat) + '</td></tr>' +
        '<tr><th>Patch unik</th><td>' + n(p.patch_unik != null ? p.patch_unik : p.dipakai) + (p.normal_patch != null ? ' (' + n(p.normal_patch) + ' normal, ' + n(p.ulkus_patch) + ' ulkus)' : '') + '</td></tr>' +
        (p.patch_dipetakan != null ? '<tr><th>Patch yang asal fotonya ditemukan (SIFT + RANSAC)</th><td>' + n(p.patch_dipetakan) + ' patch dari ' + n(p.foto_asal) + ' foto asli</td></tr>' : '') +
        (p.negatif_foto_asli ? '<tr><th>Tambahan negatif dari foto asli</th><td>' + n(p.negatif_foto_asli) + '</td></tr>' : '') +
        (p.positif_konteks ? '<tr><th>Tambahan positif berkonteks (kotak ulkus 1,5×)</th><td>' + n(p.positif_konteks) + '</td></tr>' : '') +
        '<tr><th>Total sampel training</th><td><strong>' + n(p.dipakai) + '</strong> (' + n(p.normal) + ' bukan ulkus, ' + n(p.ulkus) + ' ulkus)</td></tr>' +
        '<tr><th>Kelompok untuk validasi</th><td>' + n(p.grup_unik) + ' grup (foto asal sama / near-duplicate)</td></tr>' +
        '<tr><th>Gambar domain-sama untuk pra-latih</th><td>' + n(ds.pretrain.dipakai) + ' (dari ' + n(ds.pretrain.total) + ')</td></tr>' +
        '<tr><th>TestSet terpisah</th><td>Tidak dipakai sama sekali untuk training/pemilihan model</td></tr>' +
      '</tbody></table></div>' +
      '<div class="card"><h3 class="h4">Strategi training</h3><ol class="plain-list">' +
        '<li><strong>Pra-latih satu domain</strong> (Alzubaidi 2020): CNN menebak rotasi ' + n(ds.pretrain_crops) + ' potongan gambar tanpa label, ' + M.epochs_pretrain + ' epoch — akurasi rotasi ' + pct(M.pretrain.final_rotation_accuracy) + '.</li>' +
        '<li><strong>Pemetaan patch → foto asli</strong> (SIFT + RANSAC) untuk mengambil contoh bukan-ulkus yang realistis (latar, seprai, tepi kaki, jari).</li>' +
        '<li><strong>Fine-tune</strong> ulkus vs bukan ulkus, ' + M.epochs_finetune + ' epoch, AdamW + cosine decay, bobot kelas seimbang.</li>' +
        '<li><strong>Augmentasi</strong> (DFU_QUTNet): rotasi 90°, flip, zoom 75–100%, kecerahan, kontras, saturasi, hue.</li>' +
        '<li><strong>Validasi silang ' + M.folds + '-fold dikelompokkan per foto asli</strong> — mencegah kebocoran data.</li>' +
        '<li><strong>Kalibrasi</strong> keyakinan dengan temperature scaling.</li>' +
      '</ol></div></div></section>';

    var o = best.oof, cm = '<table class="cm"><caption>Matriks konfusi (out-of-fold, ' + n(o.tp + o.tn + o.fp + o.fn) + ' sampel)</caption>' +
      '<thead><tr><th></th><th scope="col">Prediksi: Bukan ulkus</th><th scope="col">Prediksi: Ulkus</th></tr></thead><tbody>' +
      '<tr><th scope="row">Sebenarnya: Bukan ulkus</th><td class="cm--ok">' + o.tn + '</td><td class="cm--bad">' + o.fp + '</td></tr>' +
      '<tr><th scope="row">Sebenarnya: Ulkus</th><td class="cm--bad">' + o.fn + '</td><td class="cm--ok">' + o.tp + '</td></tr></tbody></table>' +
      (pj ? '<table class="tbl"><thead><tr><th>Jenis sampel</th><th>Benar</th></tr></thead><tbody>' +
        [['patch', 'Patch asli dataset'], ['neg', 'Negatif dari foto asli'], ['ctx', 'Ulkus berkonteks (1,5×)']].map(function (k) {
          var x = pj[k[0]]; return x && x.n ? '<tr><td>' + k[1] + '</td><td>' + n(x.benar) + ' / ' + n(x.n) + ' (' + pct(x.benar / x.n, 1) + ')</td></tr>' : '';
        }).join('') + '</tbody></table>' : '');

    var keys = [['accuracy', 'Akurasi'], ['precision', 'Presisi'], ['recall', 'Recall (sensitivitas)'], ['specificity', 'Spesifisitas'], ['f1', 'F1-score']];
    var mt = '<table class="tbl tbl--metrics"><thead><tr><th>Metrik</th><th>Rata-rata ± SD ' + M.folds + ' fold</th></tr></thead><tbody>' +
      keys.map(function (k) { return '<tr><th>' + k[1] + '</th><td><strong>' + pct(best.mean[k[0]], 1) + '</strong> ± ' + pct(best.std[k[0]], 1) + '</td></tr>'; }).join('') +
      '<tr><th>AUC-ROC (out-of-fold)</th><td><strong>' + best.auc.toFixed(3).replace('.', ',') + '</strong></td></tr>' +
      '<tr><th>ECE kalibrasi (sebelum → sesudah)</th><td>' + pct(best.ece_raw, 1) + ' → <strong>' + pct(best.ece, 1) + '</strong></td></tr>' +
      '</tbody></table>';

    var abl = '';
    if (other || (ab && ab.cv && ab.cv.scratch)) {
      var A = other ? { pretrained: M.cv.pretrained, scratch: M.cv.scratch } : ab.cv;
      abl = '<div class="card"><h3 class="h4">Ablasi: pra-latih satu domain vs dari nol</h3>' +
        '<table class="tbl"><thead><tr><th>Metrik</th><th>Pra-latih</th><th>Dari nol</th></tr></thead><tbody>' +
        [['f1', 'F1-score'], ['recall', 'Recall'], ['precision', 'Presisi'], ['specificity', 'Spesifisitas']].map(function (k) {
          return '<tr><th>' + k[1] + '</th><td>' + pct(A.pretrained.mean[k[0]], 1) + '</td><td>' + pct(A.scratch.mean[k[0]], 1) + '</td></tr>';
        }).join('') +
        '<tr><th>Ulkus terlewat (FN)</th><td>' + A.pretrained.oof.fn + '</td><td>' + A.scratch.oof.fn + '</td></tr>' +
        '</tbody></table><p class="small muted">' + (other ? 'Protokol sama dengan model ini.' : 'Dari run training sebelumnya (' + esc(ab.protokol) + ').') + '</p></div>';
    }

    var val = '<section class="section-block"><h2 class="section-title">' + ic('check-circle') + ' C. Hasil validasi</h2>' +
      '<div class="stat-row">' +
        statTile('F1-score', pct(best.mean.f1, 1)) + statTile('Recall (luka tertangkap)', pct(best.mean.recall, 1)) +
        statTile('Spesifisitas (bukan luka benar)', pct(best.mean.specificity, 1)) + statTile('AUC-ROC', best.auc.toFixed(3).replace('.', ',')) +
      '</div>' +
      '<div class="two-col"><div class="card">' + mt + '</div><div class="card">' + cm + '</div></div>' +
      '<div class="two-col">' +
        '<div class="card"><h3 class="h4">Kurva ROC (out-of-fold)</h3>' + rocSvg(best.roc, best.auc) + '</div>' +
        '<div class="card"><h3 class="h4">Kurva belajar (rata-rata ' + M.folds + ' fold)</h3>' + curveSvg(best.curve_train_acc, best.curve_val_acc) + '</div>' +
      '</div>' + abl +
      '<div class="card"><h3 class="h4">Rujukan metode</h3><ul class="plain-list">' +
        '<li>Alzubaidi L. dkk. (2020). DFU_QUTNet: diabetic foot ulcer classification using novel deep convolutional neural network. <em>Multimedia Tools and Applications</em>.</li>' +
        '<li>Alzubaidi L. dkk. (2020). Towards a better understanding of transfer learning for medical imaging: a case study. <em>Applied Sciences</em>.</li>' +
        '<li>Alzubaidi L. dkk. (2022). Robust application of new deep learning tools: an experimental study in medical imaging. <em>Multimedia Tools and Applications</em>.</li>' +
      '</ul><p class="small muted">Angka di makalah tidak bisa dibandingkan langsung karena protokol pembagian data berbeda. Model ini sengaja dibuat kecil agar berjalan di HP tanpa internet.</p></div>' +
      '</section>';

    return pipe + data + val + limHtml(M, FU);
  }

  function limHtml(M, FU) {
    /* Disembunyikan secara bawaan (tertutup); pengguna bisa membukanya dengan klik. */
    return '<section class="section-block"><details class="lim-box"><summary><h2 class="section-title">' + ic('alert-triangle') + ' D. Keterbatasan</h2>' +
      '<span class="lim-box__hint"><span class="lim-box__show">Lihat</span><span class="lim-box__hide">Tutup</span>' + ic('chevron-down', 'lim-box__chev') + '</span></summary>' +
      '<div class="card"><ul class="plain-list">' +
      '<li>Dataset tidak memiliki label tingkat keparahan (mis. Wagner/Texas). Kategori <em>luas/berat</em> adalah aturan berbasis luas lesi & warna jaringan, <strong>belum divalidasi klinis</strong>.</li>' +
      (FU ? '<li>Data uji kecil (' + M.test.ulcer + ' foto ulkus), sehingga rentang ketidakpastian sensitivitas lebar. Sebagian foto berlabel ulkus tampak tanpa luka jelas; label perlu ditinjau tenaga kesehatan.</li>' +
            '<li>Latar foto di dataset tidak seimbang (mis. kursi biru lebih sering pada foto kaki normal); model bisa ikut terpengaruh latar.</li>' +
            '<li>Evaluasi lanjutan sebaiknya memakai TestSet terpisah dan foto klinis lokal (warna kulit, kamera HP, pencahayaan Indonesia).</li>'
          : '<li>Negatif dari foto asli diambil di luar kotak ulkus yang diketahui; sebagian kecil label negatif bisa keliru.</li>' +
            '<li>Evaluasi akhir sebaiknya memakai TestSet terpisah dan foto klinis lokal (warna kulit, kamera HP, pencahayaan Indonesia).</li>') +
      '<li>Model hanya mengenal 2 kelas (ulkus vs bukan ulkus). Kalus, lepuh, kuku, tato, kotoran, atau warna kulit yang sangat gelap bisa memengaruhi hasil.</li>' +
      '<li>Foto tidak dapat menilai neuropati, sirkulasi darah, atau infeksi dalam — karena itu jawaban gejala selalu menjadi penentu utama triase.</li>' +
      '<li>Bukan alat kesehatan bersertifikat; hanya untuk edukasi & skrining awal.</li>' +
      '</ul><p class="small muted">Model dilatih ' + esc(M.generated) + ' • seed ' + M.seed + ' • durasi ' + String(M.duration_min).replace('.', ',') + ' menit (CPU).</p></div></details></section>';

  }

  function statTile(label, value) { return '<div class="stat-tile"><strong>' + value + '</strong><span>' + label + '</span></div>'; }

  function rocSvg(roc, auc) {
    var W = 320, H = 260, L = 44, B = 36, T = 12, R = 12, pw = W - L - R, ph = H - T - B;
    var X = function (v) { return (L + v * pw).toFixed(1); }, Y = function (v) { return (T + (1 - v) * ph).toFixed(1); };
    var path = roc.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]) + ' ' + Y(p[1]); }).join(' ');
    var grid = '';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (g) {
      grid += '<line x1="' + X(0) + '" x2="' + X(1) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" class="ch-grid"/>' +
        '<text x="' + (L - 6) + '" y="' + (+Y(g) + 4) + '" text-anchor="end" class="ch-tick">' + g.toString().replace('.', ',') + '</text>' +
        '<text x="' + X(g) + '" y="' + (H - B + 16) + '" text-anchor="middle" class="ch-tick">' + g.toString().replace('.', ',') + '</text>';
    });
    var dots = roc.filter(function (p, i) { return i % 4 === 0; }).map(function (p) {
      return '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="7" class="ch-hit"><title>FPR ' + pct(p[0], 1) + ' • TPR ' + pct(p[1], 1) + '</title></circle>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kurva ROC, AUC ' + auc.toFixed(3) + '">' + grid +
      '<line x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(1) + '" y2="' + Y(1) + '" class="ch-diag"/>' +
      '<path d="' + path + '" class="ch-line ch-line--1"/>' + dots +
      '<text x="' + X(0.55) + '" y="' + Y(0.18) + '" class="ch-label">AUC = ' + auc.toFixed(3).replace('.', ',') + '</text>' +
      '<text x="' + (L + pw / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ch-axis">False positive rate (1 − spesifisitas)</text>' +
      '<text transform="translate(11 ' + (T + ph / 2) + ') rotate(-90)" text-anchor="middle" class="ch-axis">True positive rate (recall)</text></svg>';
  }

  function curveSvg(tr, va) {
    var W = 320, H = 260, L = 44, B = 36, T = 12, R = 60, pw = W - L - R, ph = H - T - B, n = tr.length;
    var lo = Math.max(0, Math.floor(Math.min.apply(null, tr.concat(va)) * 10) / 10);
    var X = function (i) { return (L + (n > 1 ? i / (n - 1) : 0) * pw).toFixed(1); }, Y = function (v) { return (T + (1 - (v - lo) / (1 - lo)) * ph).toFixed(1); };
    var line = function (arr) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + X(i) + ' ' + Y(v); }).join(' '); };
    var grid = '';
    for (var g = lo; g <= 1.0001; g += (1 - lo) / 4) {
      grid += '<line x1="' + X(0) + '" x2="' + X(n - 1) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" class="ch-grid"/><text x="' + (L - 6) + '" y="' + (+Y(g) + 4) + '" text-anchor="end" class="ch-tick">' + pct(g) + '</text>';
    }
    [0, Math.floor((n - 1) / 2), n - 1].forEach(function (i) { grid += '<text x="' + X(i) + '" y="' + (H - B + 16) + '" text-anchor="middle" class="ch-tick">' + (i + 1) + '</text>'; });
    var hits = va.map(function (v, i) {
      return '<rect x="' + (+X(i) - pw / n / 2).toFixed(1) + '" y="' + T + '" width="' + (pw / n).toFixed(1) + '" height="' + ph + '" class="ch-band"><title>Epoch ' + (i + 1) + ' — training ' + pct(tr[i], 1) + ', validasi ' + pct(v, 1) + '</title></rect>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kurva akurasi training dan validasi per epoch">' + grid +
      '<path d="' + line(tr) + '" class="ch-line ch-line--2"/><path d="' + line(va) + '" class="ch-line ch-line--1"/>' +
      '<text x="' + (+X(n - 1) + 6) + '" y="' + (+Y(tr[n - 1]) + (tr[n - 1] >= va[n - 1] ? -4 : 12)) + '" class="ch-label">Training</text>' +
      '<text x="' + (+X(n - 1) + 6) + '" y="' + (+Y(va[n - 1]) + (tr[n - 1] >= va[n - 1] ? 12 : -4)) + '" class="ch-label">Validasi</text>' + hits +
      '<text x="' + (L + pw / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ch-axis">Epoch</text>' +
      '<text transform="translate(11 ' + (T + ph / 2) + ') rotate(-90)" text-anchor="middle" class="ch-axis">Akurasi</text></svg>' +
      '<p class="chart-legend"><span><i class="lg lg--1"></i>Validasi</span><span><i class="lg lg--2"></i>Training</span></p>';
  }

  function mountProcessCanvases() {
    var res = photoState.status === 'done' ? photoState.result : null;
    if (!res) return;
    Array.prototype.forEach.call(app.querySelectorAll('[data-stage]'), function (box) {
      var src = res.stages[box.getAttribute('data-stage')];
      if (!src) return;
      var c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      c.className = 'stage-canvas' + (box.getAttribute('data-stage') === 'features' ? ' is-pixel' : '');
      box.appendChild(c);
    });
  }

  /* =========================================================
   *  HALAMAN: PERAWATAN (edukasi praktis)
   * ======================================================= */
  var CARE_TABS = [
    { id: 'luka', label: 'Menutup Luka', icon: 'bandage' },
    { id: 'tanda', label: 'Tanda Bahaya', icon: 'alert-triangle' },
    { id: 'harian', label: 'Cek Kaki Harian', icon: 'eye' },
    { id: 'alas-kaki', label: 'Alas Kaki', icon: 'shoe' },
    { id: 'video', label: 'Video', icon: 'play' }
  ];

  function renderCare(r) {
    var ids = CARE_TABS.map(function (t) { return t.id; });
    var tab = ids.indexOf(r.sub) > -1 ? r.sub : 'luka';
    var panel = { 'luka': careWound, 'tanda': careSigns, 'harian': careDaily, 'alas-kaki': careFootwear, 'video': careVideo }[tab]();
    app.innerHTML = pageHead({ badge: ic('book') + ' Perawatan', title: 'Perawatan kaki diabetik', sub: 'Panduan praktis untuk penderita dan keluarga, mengacu pada IWGDF 2023 dan pedoman Kemenkes/PERKENI.' }) +
      '<div class="container section">' +
      '<nav class="tabs" aria-label="Topik perawatan"><div class="tabs__scroll">' + CARE_TABS.map(function (t) {
        return '<a href="#/perawatan/' + t.id + '" class="tab' + (t.id === tab ? ' is-active' : '') + '"' + (t.id === tab ? ' aria-current="page"' : '') + '>' + ic(t.icon) + ' ' + t.label + '</a>';
      }).join('') + '</div></nav>' +
      '<div class="tab-panel" id="tab-panel">' + panel + '</div></div>';
  }

  function careWound() {
    return '<div class="alert alert--error">' + ic('alert-triangle') + '<span><strong>Kulit menghitam, kemerahan makin meluas, atau demam?</strong> <a class="link-inline" href="#/darurat">Segera ke IGD</a> atau telepon 119. <strong>Ada nanah atau bau?</strong> Jangan dirawat sendiri — periksakan ke Puskesmas/RS hari ini.</span></div>' +
      firstAidHtml(false) +
      '<div class="cta-strip"><div><strong>Belum yakin seberapa serius kondisinya?</strong><p>Cek kaki 3 menit untuk mendapat warna hasil dan langkah yang jelas.</p></div>' +
      '<a class="btn btn-light" href="#/cek-kaki" data-action="start-cek">Cek Kaki Sekarang ' + ic('arrow-right') + '</a></div>';
  }

  var LEVEL_TXT = { merah: 'MERAH • IGD sekarang', oranye: 'ORANYE • faskes ≤ 24 jam', kuning: 'KUNING • periksa ≤ 1 minggu' };
  var LEVEL_TONE = { merah: 'darurat', oranye: 'tinggi', kuning: 'sedang' };
  function careSigns() {
    return '<h2 class="section-title">Kenali tanda bahaya pada kaki</h2>' +
      '<p class="muted section-sub">Foto nyata dari Wikimedia Commons (lisensi terbuka). Foto luka diburamkan — ketuk untuk melihat.</p>' +
      '<div class="sign-grid">' + D.eduSigns.map(function (s) {
        return '<article class="sign risk--' + LEVEL_TONE[s.level] + '">' + photoFig(s.photo, '') +
          '<div class="sign__body"><span class="chip">' + LEVEL_TXT[s.level] + '</span><h3>' + esc(s.title) + '</h3>' +
          '<p class="sign__ciri">' + esc(s.ciri) + '</p>' +
          '<div class="do"><span>' + ic('check') + ' Lakukan</span><p>' + esc(s.boleh) + '</p></div>' +
          '<div class="dont"><span>' + ic('ban') + ' Jangan</span><p>' + esc(s.dilarang) + '</p></div></div>' +
          '</article>';
      }).join('') + '</div>' +
      '<div class="cta-strip"><div><strong>Menemukan salah satu tanda di atas?</strong><p>Cek kaki untuk mengetahui seberapa cepat harus ke fasilitas kesehatan.</p></div>' +
      '<a class="btn btn-light" href="#/cek-kaki" data-action="start-cek">Cek Kaki Sekarang ' + ic('arrow-right') + '</a></div>';
  }

  function dailyState() {
    var s = store.get(K.daily, null);
    if (!s || s.date !== todayKey() || !Array.isArray(s.items)) s = { date: todayKey(), items: [false, false, false, false] };
    return s;
  }
  function dailyWidget() {
    var s = dailyState();
    var done = s.items.filter(Boolean).length;
    return '<div class="card daily" id="daily">' +
      '<div class="daily__head"><div><h2 class="h3">' + ic('list') + ' Checklist kaki hari ini</h2>' +
      '<p class="muted">Tersimpan di HP Anda & otomatis kosong lagi setiap hari.</p></div>' +
      '<div class="ring" style="--p:' + Math.round(done / 4 * 100) + '"><span>' + done + '/4</span></div></div>' +
      '<ul class="daily__list">' + D.dailyChecklist.map(function (t, i) {
        return '<li><label class="check' + (s.items[i] ? ' is-checked' : '') + '"><input type="checkbox" data-daily="' + i + '"' + (s.items[i] ? ' checked' : '') + '>' +
          '<span class="check__box" aria-hidden="true">' + ic('check') + '</span><span>' + esc(t) + '</span></label></li>';
      }).join('') + '</ul>' +
      (done === 4 ? '<p class="daily__done">' + ic('star') + ' Hebat! Semua kebiasaan baik hari ini sudah dilakukan.</p>' : '') + '</div>';
  }

  function careDaily() {
    return '<h2 class="section-title">Rutinitas cek kaki 5 menit setiap malam</h2>' +
      '<div class="steps-row">' + D.nightRoutine.map(function (s, i) {
        return '<article class="step-card"><span class="step-card__num">Langkah ' + (i + 1) + '</span>' +
          '<span class="step-card__icon">' + ic(s.icon) + '</span><h3>' + s.title + '</h3><p>' + s.text + '</p></article>';
      }).join('') + '</div>' +
      '<div class="two-col">' + dailyWidget() +
        '<div class="card iptt-edu"><div class="iptt-edu__text"><span class="eyebrow">' + ic('hand') + ' Tes sentuhan Ipswich</span>' +
          '<h2 class="h3">Cek mati rasa di rumah — 1 menit, tanpa alat</h2>' +
          '<ol class="guide-list">' + D.ipttGuide.map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ol>' +
          '<p class="callout">' + ic('info') + '<span>Jika <strong>2 titik atau lebih tidak terasa</strong>, ada tanda mati rasa. Tetap minta pemeriksaan <strong>monofilamen 10 g</strong> di Puskesmas.</span></p>' +
        '</div><figure class="iptt-edu__fig">' + ipttSvg(false) + '<figcaption>Urutan titik sentuh 1–6.</figcaption></figure></div>' +
      '</div>';
  }

  /* Ilustrasi alas kaki: potongan dari satu gambar, assets/img/alas-kaki/ */
  var SHOE_GOOD = [['aman-ujung', 'Ujung sepatu lebar'], ['aman-sol', 'Sol empuk & tebal'], ['aman-kaus', 'Kaus kaki katun lembut'], ['aman-sandal', 'Sandal khusus dalam rumah']];
  var SHOE_BAD = [['hindari-nyeker', 'Tanpa alas kaki (nyeker)'], ['hindari-hak', 'Sepatu sempit & hak tinggi'], ['hindari-jepit', 'Sandal jepit tipis'], ['hindari-periksa', 'Memakai tanpa diperiksa']];
  function shoeTiles(list, kind) {
    return '<ul class="shoe-tiles shoe-tiles--' + kind + '">' + list.map(function (x) {
      return '<li><img src="assets/img/alas-kaki/' + x[0] + '.jpg" alt="' + esc(x[1]) + '" loading="lazy" width="216" height="216"><span>' + esc(x[1]) + '</span></li>';
    }).join('') + '</ul>';
  }

  function careFootwear() {
    var p = D.pressurePoints[ppActive];
    return '<div class="fact-banner">' + ic('alert-triangle') + '<div><strong class="fact-banner__title">Jangan nyeker, juga di dalam rumah</strong>' +
      '<p>Kaki yang mati rasa tidak merasakan kerikil, paku, atau lantai panas. IWGDF menganjurkan penyandang diabetes berisiko <strong>selalu memakai alas kaki</strong>, di dalam maupun di luar rumah.</p></div></div>' +
      '<div class="card pressure"><div class="pressure__map">' + pressureSvg() + '</div>' +
        '<div class="pressure__info"><span class="eyebrow">' + ic('activity') + ' Peta interaktif</span>' +
        '<h2 class="h3">4 titik rawan tekanan</h2><p class="muted">Ketuk nomor untuk melihat penjelasan.</p>' +
        '<div class="pp-list">' + D.pressurePoints.map(function (x, i) {
          return '<button type="button" class="pp-item' + (i === ppActive ? ' is-active' : '') + '" data-action="pp" data-idx="' + i + '"><span>' + (i + 1) + '</span>' + esc(x.name) + '</button>';
        }).join('') + '</div>' +
        '<div class="pp-detail" id="pp-detail" aria-live="polite"><strong>' + esc(p.name) + '</strong><p>' + esc(p.text) + '</p></div>' +
      '</div></div>' +
      '<div class="two-col">' +
        '<div class="card list-card list-card--good"><h2 class="h3">' + ic('check-circle') + ' Alas kaki yang aman</h2>' + shoeTiles(SHOE_GOOD, 'good') + '<ul>' +
          D.footwearGood.map(function (x) { return '<li>' + ic('check') + '<span>' + x + '</span></li>'; }).join('') + '</ul></div>' +
        '<div class="card list-card list-card--bad"><h2 class="h3">' + ic('ban') + ' Hindari</h2>' + shoeTiles(SHOE_BAD, 'bad') + '<ul>' +
          D.footwearBad.map(function (x) { return '<li>' + ic('x') + '<span>' + x + '</span></li>'; }).join('') + '</ul></div>' +
      '</div>';
  }

  function careVideo() {
    var m = D.introVideo;
    var main = m ? '<article class="video video--main">' +
        '<button type="button" class="video__thumb" data-action="play-video" data-yt="' + esc(m.id) + '" aria-label="Putar video: ' + esc(m.title) + '">' +
          '<img src="https://i.ytimg.com/vi/' + esc(m.id) + '/hqdefault.jpg" alt="" loading="lazy"><span class="video__play">' + ic('play') + '</span>' +
          '<span class="video__topic">' + esc(m.topic) + '</span></button>' +
        '<div class="video__body"><span class="video__badge">' + ic('star') + ' Video utama</span><h3>' + esc(m.title) + '</h3><p>' + esc(m.desc) + '</p>' +
          '<p class="video__channel">' + ic('play') + ' ' + esc(m.channel) + '</p>' +
          '<a class="video__cta" href="https://www.youtube.com/watch?v=' + esc(m.id) + '" target="_blank" rel="noopener">' + ic('external') + ' Buka di YouTube</a></div></article>' : '';
    return (main ? '<h2 class="section-title">Kenalan dengan CekKaki.my.id</h2>' + main : '') +
      '<h2 class="section-title"' + (main ? ' style="margin-top:36px"' : '') + '>Video dari rumah sakit & tenaga kesehatan</h2>' +
      '<p class="muted section-sub">Diputar dari YouTube (perlu internet). Isi video menjadi tanggung jawab kanal pembuatnya.</p>' +
      '<div class="video-grid">' + D.videos.map(function (v) {
        return '<article class="video">' +
          '<button type="button" class="video__thumb" data-action="play-video" data-yt="' + esc(v.id) + '" aria-label="Putar video: ' + esc(v.title) + '">' +
            '<img src="https://i.ytimg.com/vi/' + esc(v.id) + '/hqdefault.jpg" alt="" loading="lazy"><span class="video__play">' + ic('play') + '</span>' +
            '<span class="video__topic">' + esc(v.topic) + '</span></button>' +
          '<div class="video__body"><h3>' + esc(v.title) + '</h3><p class="video__channel">' + ic('hospital') + ' ' + esc(v.channel) + '</p>' +
          '<a class="video__cta" href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">' + ic('external') + ' Buka di YouTube</a></div></article>';
      }).join('') + '</div>';
  }

  /* =========================================================
   *  HALAMAN: FASKES & DARURAT
   * ======================================================= */
  function renderEmergency() {
    app.innerHTML = pageHead({ tone: 'danger', badge: ic('phone') + ' Faskes & Darurat', title: 'Faskes & Darurat', sub: 'Cari Puskesmas/rumah sakit terdekat atau telepon 119. Kenali kapan harus ke IGD.' }) +
      '<div class="container section">' +
      '<div class="result-top">' +
        '<div class="card sos-card"><h2 class="h3">' + ic('alert-triangle') + ' Segera ke IGD jika ada salah satu:</h2>' +
          '<ul class="danger-list">' +
            '<li>' + ic('alert-triangle') + '<span>Nanah, cairan keruh, atau bau busuk dari luka</span></li>' +
            '<li>' + ic('alert-triangle') + '<span>Kaki bengkak, merah, panas, dan kemerahannya meluas</span></li>' +
            '<li>' + ic('alert-triangle') + '<span>Kulit atau jari kaki menghitam / kebiruan</span></li>' +
            '<li>' + ic('alert-triangle') + '<span>Demam atau menggigil disertai luka di kaki</span></li>' +
          '</ul>' +
          '<a class="btn btn-danger btn-lg btn-block" href="tel:119" data-track="call119">' + ic('phone') + ' Telepon 119 (Ambulans)</a>' +
          '<a class="btn btn-danger-outline btn-lg btn-block" href="' + mapsUrl('IGD rumah sakit terdekat') + '" target="_blank" rel="noopener" data-track="maps_igd">' + ic('map-pin') + ' Cari IGD Terdekat</a></div>' +
        '<div class="card"><h2 class="h3">' + ic('map-pin') + ' Ada luka tanpa tanda di atas?</h2>' +
          '<p>Periksakan ke Puskesmas atau rumah sakit <strong>dalam 24 jam</strong>. Luka kaki diabetes bisa memburuk dalam hitungan hari.</p>' +
          '<a class="btn btn-primary btn-lg btn-block" href="' + mapsUrl('Puskesmas terdekat') + '" target="_blank" rel="noopener" data-track="maps_puskesmas">' + ic('map-pin') + ' Cari Puskesmas Terdekat</a>' +
          '<a class="btn btn-outline btn-lg btn-block" href="' + mapsUrl('Rumah sakit terdekat') + '" target="_blank" rel="noopener" data-track="maps_rs">' + ic('hospital') + ' Cari Rumah Sakit Terdekat</a>' +
          '<button type="button" class="btn btn-wa btn-lg btn-block" data-action="share-wa">' + ic('chat') + ' Kirim hasil cek ke WhatsApp</button></div>' +
      '</div>' +
      firstAidHtml(false) +
      '<div class="card"><h2 class="h3">' + ic('camera') + ' Foto kaki untuk ditunjukkan ke dokter</h2>' + photoGuide() +
        '<p class="small muted">Foto yang jelas membantu dokter/perawat menilai perkembangan luka. Foto juga bisa dianalisis di langkah 1 <a class="link-inline" href="#/cek-kaki">Cek Kaki</a>.</p></div>' +
      '</div>';
  }

  /* =========================================================
   *  HALAMAN: RINGKASAN & SURVEI
   * ======================================================= */
  function buildSummaryText() {
    var r = store.get(K.cek, null);
    var L = ['*Ringkasan Cek Kaki — CekKaki.my.id*', 'Dibuat: ' + fmtDate(new Date().toISOString())];
    if (r && D.triage[r.level]) {
      var t = resultView(r);
      L.push('', '*HASIL: ' + t.label + (r.tag ? ' (' + r.tag + ')' : '') + '*', t.when, 'Tanggal cek: ' + fmtDate(r.date));
      if (r.base && COL_INFO[r.col]) L.push('Gejala & riwayat: ' + LV_NAME[r.base] + ' • Analisis foto (AI): ' + COL_INFO[r.col].label);
      L.push('', 'Dasar hasil:');
      r.reasons.forEach(function (x) { L.push('- ' + x); });
      if (r.photo) {
        L.push('', 'Foto kaki (perkiraan komputer): ' + SEV[r.photo.verdict].label.replace('Foto: ', ''));
        if (!noConf(r.photo.verdict)) L.push('- Keyakinan: ' + pctConf(r.photo.confidence));
        if (r.photo.isUlcer && r.photo.verdict !== 'kurang_jelas') L.push('- Area ditandai: ' + r.photo.lesions + ', luas ±' + pct(r.photo.areaFrac) + ' permukaan kaki di foto');
      }
      L.push('', 'Saran: ' + stripTags(t.title));
      (r.notes || []).forEach(function (n) { if (/^Catatan silang/.test(n)) L.push(n); });
    } else {
      L.push('', 'Belum ada hasil cek kaki.');
    }
    L.push('', 'Catatan: ini skrining awal mandiri, BUKAN diagnosis. Tunjukkan ringkasan ini kepada tenaga kesehatan.');
    var url = getSiteUrl();
    if (url) L.push('Cek kaki gratis: ' + url);
    return L.join('\n');
  }

  function shareWA() {
    track('share_whatsapp');
    window.open('https://wa.me/?text=' + encodeURIComponent(buildSummaryText()), '_blank', 'noopener');
  }

  function shareLink() {
    var url = getSiteUrl() || location.href.split('#')[0];
    var data = { title: 'CekKaki.my.id', text: 'Kenali dan cek luka kaki diabetik dalam 3 menit — gratis, tanpa login.', url: url };
    track('share_link');
    if (navigator.share) { navigator.share(data).catch(function () { /* dibatalkan */ }); return; }
    copyText(data.text + ' ' + url).then(function (ok) { toast(ok ? 'Link berhasil disalin. Tempel di WhatsApp atau media sosial.' : 'Salin link ini: ' + url); });
  }

  var surveyDraft = { mudah: '', paham: '', saran: '' };
  var surveyJustSent = false;

  /* Foto hasil analisis untuk ringkasan/cetak. Foto TIDAK disimpan permanen (privasi):
   * hanya tersedia selama halaman belum dimuat ulang sejak foto dianalisis. */
  function summaryPhoto(r, ph) {
    var res = photoState.status === 'done' && photoState.result;
    if (!res || !cek.result || cek.result.date !== r.date) {
      return '<p class="small muted sum-photo__none">Gambar foto tidak disimpan di perangkat. Untuk memasukkan gambar ke laporan, lakukan Cek Kaki dengan foto lalu buka ringkasan ini tanpa memuat ulang halaman.</p>';
    }
    var src = res.stages.final, k = Math.min(1, 900 / Math.max(src.width, src.height));
    var c = document.createElement('canvas');
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    var boxes = ph.isUlcer && ph.verdict !== 'kurang_jelas';
    return '<figure class="sum-photo"><img src="' + c.toDataURL('image/jpeg', 0.85) + '" alt="Foto kaki yang dianalisis' + (boxes ? ', area mirip luka ditandai kotak merah' : '') + '" width="' + c.width + '" height="' + c.height + '">' +
      '<figcaption>' + (boxes ? 'Kotak merah bernomor = area yang mirip luka menurut komputer.' : 'Foto yang dianalisis komputer.') + '</figcaption></figure>';
  }

  function renderResult() {
    var r = store.get(K.cek, null);
    if (r && !D.triage[r.level]) r = null;
    var hist = store.get(K.history, []);
    if (!Array.isArray(hist)) hist = [];
    hist = hist.filter(function (h) { return h && D.triage[h.level]; });

    var head = pageHead({ badge: ic('clipboard') + ' Ringkasan', title: 'Ringkasan hasil cek kaki', sub: 'Unduh, screenshot, atau kirim ringkasan ini, lalu bawa saat ke Puskesmas/dokter.' });

    if (!r) {
      app.innerHTML = head + '<div class="container section narrow"><div class="card empty">' + ic('clipboard', 'empty__ic') +
        '<h2 class="h3">Belum ada hasil</h2><p class="muted">Lakukan Cek Kaki terlebih dahulu. Hasil hanya tersimpan di perangkat ini.</p>' +
        '<div class="action-grid"><a class="btn btn-primary btn-lg" href="#/cek-kaki" data-action="start-cek">' + ic('foot') + ' Cek Kaki Sekarang</a></div></div></div>';
      return;
    }
    var t = resultView(r);
    var ph = r.photo;

    app.innerHTML = head + '<div class="container section narrow">' +
      '<div class="summary-card" id="print-area">' +
        '<div class="summary-card__top"><img src="assets/img/logo.svg" alt="" width="40" height="40"><div><strong>CekKaki<span>.my.id</span></strong><small>Ringkasan Cek Kaki</small></div>' +
        '<span class="summary-card__date">' + fmtDate(new Date().toISOString()) + '</span></div>' +
        '<section class="sum-block risk--' + t.tone + '"><div class="sum-block__head">' + ic(t.icon) + '<div><span>Hasil cek kaki</span><strong>' + t.label + '</strong><small>' + t.when + ' • ' + fmtDate(r.date) + '</small></div></div>' +
          '<dl class="kv"><div><dt>Dasar hasil</dt><dd><ul class="plain-list">' + r.reasons.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></dd></div>' +
          '<div><dt>Tes sentuhan</dt><dd>' + (r.ipttDone ? r.ipttNumb + ' dari 6 titik tidak terasa' : 'Tidak dilakukan') + '</dd></div>' +
          (ph ? '<div><dt>Foto kaki (perkiraan komputer)</dt><dd>' + SEV[ph.verdict].label.replace('Foto: ', '') +
            (!noConf(ph.verdict) ? ' — keyakinan ' + pctConf(ph.confidence) : '') +
            (ph.isUlcer && ph.verdict !== 'kurang_jelas' ? '; ' + ph.lesions + ' area, ±' + pct(ph.areaFrac) + ' permukaan kaki' : '') +
            summaryPhoto(r, ph) + '</dd></div>' : '') +
          '<div><dt>Yang perlu dilakukan</dt><dd>' + t.title + '<ol class="action-list action-list--sm">' + t.actions.map(function (a) { return '<li>' + a + '</li>'; }).join('') + '</ol></dd></div></dl></section>' +
        '<p class="summary-card__note">' + ic('info') + '<span>Hasil ini adalah skrining awal mandiri, <strong>bukan diagnosis</strong>. Tunjukkan kepada tenaga kesehatan.</span></p>' +
      '</div>' +
      '<div class="action-grid no-print">' +
        '<button type="button" class="btn btn-primary btn-lg" data-action="print">' + ic('download') + ' Unduh PDF / Cetak</button>' +
        '<button type="button" class="btn btn-wa btn-lg" data-action="share-wa">' + ic('chat') + ' Kirim ke WhatsApp</button>' +
        '<a class="btn btn-outline btn-lg" href="#/darurat">' + ic('map-pin') + ' Cari Puskesmas / RS</a>' +
        '<button type="button" class="btn btn-outline btn-lg" data-action="share-link">' + ic('share') + ' Bagikan Web Ini</button>' +
      '</div>' +
      surveyHtml() +
      (hist.length ? '<div class="card no-print"><h2 class="h3">' + ic('clock') + ' Riwayat cek di perangkat ini</h2><ul class="history">' +
        hist.slice(0, 10).map(function (h) {
          var ht = D.triage[h.level];
          return '<li><span class="history__type">' + ic('foot') + 'Cek kaki' + (h.foto ? ' + foto' : '') + '</span>' +
            '<span class="chip risk--' + ht.tone + '">' + ht.label + '</span><span class="history__date">' + fmtDate(h.date) + '</span></li>';
        }).join('') + '</ul>' +
        '<button type="button" class="btn btn-ghost" data-action="clear-data">' + ic('trash') + ' Hapus semua data di perangkat ini</button></div>' : '') +
      '</div>';
  }

  function surveyHtml() {
    if (surveyJustSent) {
      return '<div class="card survey survey--done no-print">' + ic('heart', 'empty__ic') + '<h2 class="h3">Terima kasih atas masukan Anda!</h2>' +
        '<p class="muted">Masukan Anda membantu kami membuat CekKaki.my.id lebih bermanfaat.</p></div>';
    }
    var s = surveyDraft;
    return '<div class="card survey no-print"><h2 class="h3">' + ic('star') + ' Mini-survei (15 detik)</h2>' +
      '<p class="muted">Bantu kami memperbaiki web ini. Tanpa data pribadi.</p>' +
      '<form data-scope="survey" novalidate onsubmit="return false">' +
      '<fieldset class="q"><legend><span class="q__num">a</span><span>Seberapa mudah web ini digunakan?</span></legend>' +
        '<div class="scale">' + [1, 2, 3, 4, 5].map(function (n) {
          return '<label class="scale__item"><input type="radio" name="mudah" value="' + n + '"' + (s.mudah === String(n) ? ' checked' : '') + '><span>' + n + '</span></label>';
        }).join('') + '</div><div class="scale__legend"><span>Sangat sulit</span><span>Sangat mudah</span></div></fieldset>' +
      '<fieldset class="q"><legend><span class="q__num">b</span><span>Apakah Anda jadi lebih paham tanda bahaya luka kaki diabetes?</span></legend>' +
        '<div class="options options--3">' + radio('paham', 'Ya', 'Ya', s.paham === 'Ya') + radio('paham', 'Cukup', 'Cukup', s.paham === 'Cukup') + radio('paham', 'Tidak', 'Tidak', s.paham === 'Tidak') + '</div></fieldset>' +
      '<fieldset class="q"><legend><span class="q__num">c</span><span>Saran singkat <em class="opt">opsional</em></span></legend>' +
        '<textarea name="saran" rows="3" maxlength="300" placeholder="Tulis saran Anda di sini…">' + esc(s.saran) + '</textarea></fieldset>' +
      '<p class="q__error q__error--block" id="survey-error" hidden>' + ic('alert-circle') + ' Mohon jawab pertanyaan (a) dan (b).</p>' +
      '<button type="button" class="btn btn-primary btn-block" data-action="survey-submit">Kirim Masukan ' + ic('arrow-right') + '</button>' +
      '</form></div>';
  }

  function submitSurvey() {
    var s = surveyDraft, err = document.getElementById('survey-error');
    if (!s.mudah || !s.paham) { if (err) err.hidden = false; return; }
    var r = store.get(K.cek, null);
    var payload = { timestamp: new Date().toISOString(), kemudahan: Number(s.mudah), pemahaman: s.paham, saran: s.saran.slice(0, 300), peran: getRole(), hasil: r ? r.level : '' };
    var list = store.get(K.survey, []);
    if (!Array.isArray(list)) list = [];
    list.push(payload);
    store.set(K.survey, list);
    if (CFG.surveyWebhook) {
      try {
        fetch(CFG.surveyWebhook, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
          .catch(function () { /* offline: data tetap tersimpan lokal */ });
      } catch (e) { /* abaikan */ }
    }
    track('survey_submit', { kemudahan: payload.kemudahan, pemahaman: payload.pemahaman });
    surveyJustSent = true;
    surveyDraft = { mudah: '', paham: '', saran: '' };
    var card = app.querySelector('.survey');
    if (card) card.outerHTML = surveyHtml();
    toast('Terima kasih! Masukan Anda sudah terkirim.');
  }

  /* =========================================================
   *  404
   * ======================================================= */
  function renderNotFound() {
    app.innerHTML = '<div class="container section narrow"><div class="card empty">' + ic('alert-circle', 'empty__ic') +
      '<h1 class="h2" tabindex="-1">Halaman tidak ditemukan</h1><p class="muted">Alamat yang Anda buka tidak tersedia.</p>' +
      '<a class="btn btn-primary btn-lg" href="#/">' + ic('home') + ' Kembali ke Beranda</a></div></div>';
  }

  /* =========================================================
   *  ROUTER
   * ======================================================= */
  var TITLES = {
    '': 'CekKaki.my.id — Kenali & Cegah Luka Kaki Diabetik',
    'cek-kaki': 'Cek Kaki — CekKaki.my.id',
    'perawatan': 'Perawatan Kaki Diabetik — CekKaki.my.id',
    'darurat': 'Faskes & Darurat — CekKaki.my.id',
    'hasil': 'Ringkasan Hasil — CekKaki.my.id',
    'tentang-model': 'Tentang Model Foto — CekKaki.my.id'
  };
  var ROUTES = { '': renderHome, 'cek-kaki': renderCek, 'perawatan': renderCare, 'darurat': renderEmergency, 'hasil': renderResult, 'tentang-model': renderAbout };
  /* Alamat lama tetap berfungsi */
  var REDIRECT = { 'foto-kaki': function (r) { return r.sub === 'proses' ? '#/tentang-model' : '#/cek-kaki'; }, 'edukasi': function (r) { return '#/perawatan/' + (r.sub === 'alas-kaki' ? 'alas-kaki' : r.sub === 'video' ? 'video' : r.sub === 'cara-cek' ? 'harian' : 'tanda'); }, 'cek-ginjal': function () { return '#/'; } };
  var lastKey = null;

  function parseRoute() {
    var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    var parts = h.split('/');
    return { path: parts[0] || '', sub: parts[1] || '' };
  }

  function updateNav(path) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      var on = a.getAttribute('data-nav') === path;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function router() {
    var r = parseRoute();
    if (REDIRECT[r.path]) { location.replace(REDIRECT[r.path](r)); return; }
    if (r.path === 'cek-kaki' && r.sub === 'hasil' && !cek.result) { location.replace('#/cek-kaki'); return; }
    if (r.path === 'cek-kaki' && r.sub !== 'hasil' && cek.step === 'hasil') { cek = newCek(); photoState = { status: 'idle', progress: 0, label: '', result: null, imgUrl: '', error: '', heat: false }; }
    var fn = ROUTES.hasOwnProperty(r.path) ? ROUTES[r.path] : renderNotFound;
    var key = r.path + '/' + r.sub + '/' + (r.path === 'cek-kaki' ? cek.step : '');
    var samePage = key === lastKey;
    if (r.path !== 'hasil') surveyJustSent = false;
    document.title = TITLES[r.path] || 'CekKaki.my.id';
    try {
      fn(r);
    } catch (e) {
      console.error(e);
      app.innerHTML = '<div class="container section narrow"><div class="card empty">' + ic('alert-circle', 'empty__ic') +
        '<h1 class="h2">Terjadi kendala</h1><p class="muted">Muat ulang halaman. Jika masih terjadi, hapus data situs di browser.</p>' +
        '<a class="btn btn-primary" href="#/">Kembali ke Beranda</a></div></div>';
    }
    updateNav(r.path);
    if (!samePage) {
      window.scrollTo(0, 0);
      var h1 = app.querySelector('h1');
      if (h1 && lastKey !== null) { try { h1.focus({ preventScroll: true }); } catch (e) { h1.focus(); } }
      trackPage(r.path);
    }
    lastKey = key;
  }

  function go(hash) { if (location.hash === hash) router(); else location.hash = hash; }

  function rerenderAndTop() {
    router();
    var top = app.querySelector('.stepper') || app;
    window.scrollTo(0, Math.max(0, top.getBoundingClientRect().top + window.pageYOffset - 90));
  }

  function focusMissing(id) {
    var first = document.getElementById('q-' + id) || document.querySelector('[data-q="' + id + '"]:not([hidden])');
    if (!first) return;
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    var inp = first.querySelector('input');
    if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { /* */ } }
  }

  /* =========================================================
   *  AKSI (event delegation)
   * ======================================================= */
  var ACTIONS = {
    'start-cek': function () {
      cek = newCek();
      photoState = { status: 'idle', progress: 0, label: '', result: null, imgUrl: '', error: '', heat: false };
      go('#/cek-kaki');
    },
    'set-role': function (el) {
      var r = el.getAttribute('data-role');
      store.set(K.role, r);
      Array.prototype.forEach.call(app.querySelectorAll('[data-action="set-role"]'), function (b) {
        var on = b === el;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      track('select_role', { role: r });
    },
    'cek-next': function () {
      if (cek.step !== 2) { cek.step = 2; return rerenderAndTop(); }
      if (anyDanger()) { cek.missing = []; cek.skinError = false; return finishCek(); }   // tanda bahaya: hasil langsung
      var qs = activeBlock1().concat(D.riskQuestions);
      var miss = qs.filter(function (q) { return !cek.answers[q.id]; }).map(function (q) { return q.id; });
      cek.missing = miss;
      var skinMiss = !cek.skin.length;
      cek.skinError = skinMiss;
      if (miss.length || skinMiss) {
        router();
        if (miss.length) focusMissing(miss[0]);
        else { var g = document.getElementById('q-skin'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        toast(miss.length ? 'Masih ada ' + miss.length + ' pertanyaan yang belum dijawab.' : 'Centang minimal satu kondisi kulit.');
        return;
      }
      finishCek();
    },
    'cek-back': function () {
      cek.step = 1;
      if (photoState.status === 'error') photoState.status = 'idle';
      rerenderAndTop();
    },
    'cek-skip-photo': function () {
      if (photoState.status !== 'done') photoState = { status: 'idle', progress: 0, label: '', result: null, imgUrl: '', error: '', heat: false };
      cek.step = 2;
      rerenderAndTop();
    },
    'cek-photo-clear': function () {
      if (photoState.imgUrl) { try { URL.revokeObjectURL(photoState.imgUrl); } catch (e) { /* */ } }
      photoState = { status: 'idle', progress: 0, label: '', result: null, imgUrl: '', error: '', heat: false };
      cek.photoDecision = '';
      rerenderAndTop();
    },
    'cek-restart': function () { ACTIONS['start-cek'](); window.scrollTo(0, 0); },
    'photo-confirm': function (el) {
      var v = el.getAttribute('data-val');
      cek.photoDecision = v;
      if (v === 'ya') cek.answers.luka = 'ya';
      refreshResult(v === 'ya' ? 'Hasil diperbarui: ada luka terbuka.' : 'Terima kasih — hasil diperbarui.');
    },
    'toggle-toe': function (el) {
      var i = +el.getAttribute('data-idx');
      if (isNaN(i) || i < 0 || i > 5) return;
      cek.iptt[i] = !cek.iptt[i];
      if (!cek.ipttDone) {
        cek.ipttDone = true;
        var cb = app.querySelector('[data-iptt-done]');
        if (cb) { cb.checked = true; cb.closest('.check').classList.add('is-checked'); }
      }
      updateIpttUI();
    },
    'reveal-photo': function (el) {
      var fig = el.closest('.rphoto');
      if (!fig) return;
      fig.classList.add('is-revealed');
      var h = fig.querySelector('.rphoto__hide'); if (h) h.focus();
    },
    'hide-photo': function (el) {
      var fig = el.closest('.rphoto');
      if (!fig) return;
      fig.classList.remove('is-revealed');
      var r = fig.querySelector('.rphoto__reveal'); if (r) r.focus();
    },
    'pp': function (el) {
      var i = +el.getAttribute('data-idx');
      if (isNaN(i) || !D.pressurePoints[i]) return;
      ppActive = i;
      Array.prototype.forEach.call(app.querySelectorAll('.pp, .pp-item'), function (n) { n.classList.toggle('is-active', +n.getAttribute('data-idx') === i); });
      var d = document.getElementById('pp-detail'), p = D.pressurePoints[i];
      if (d) d.innerHTML = '<strong>' + esc(p.name) + '</strong><p>' + esc(p.text) + '</p>';
    },
    'play-video': function (el) {
      var id = el.getAttribute('data-yt');
      if (!/^[\w-]{11}$/.test(id || '')) return;
      var wrap = document.createElement('div');
      wrap.className = 'video__frame';
      wrap.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0" title="Video edukasi" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
      el.parentNode.replaceChild(wrap, el);
      track('play_video', { id: id });
    },
    'share-wa': shareWA,
    'share-link': shareLink,
    'print': function () { track('download_pdf'); window.print(); },
    'survey-submit': submitSurvey,
    'clear-data': function () {
      if (!window.confirm('Hapus semua hasil cek, riwayat, dan checklist di perangkat ini?')) return;
      [K.cek, K.history, K.daily, K.survey].forEach(store.del);
      cek = newCek();
      toast('Semua data di perangkat ini sudah dihapus.');
      router();
    }
  };

  function onClick(e) {
    var el = e.target.closest('[data-action]');
    if (el && (app.contains(el) || el.closest('.topbar, .bottomnav'))) {
      var fn = ACTIONS[el.getAttribute('data-action')];
      if (fn) { e.preventDefault(); fn(el, e); }
      return;
    }
    var t = e.target.closest('[data-track]');
    if (t) track('click_' + t.getAttribute('data-track'));
  }

  function onChange(e) {
    var t = e.target;
    if (t.hasAttribute('data-photo-input')) {
      var file = t.files && t.files[0];
      t.value = '';
      handlePhotoFile(file);
      return;
    }
    if (t.hasAttribute('data-photo-heat')) {
      photoState.heat = t.checked;
      mountPhotoCanvas();
      return;
    }
    if (t.hasAttribute('data-iptt-done')) {
      cek.ipttDone = t.checked;
      t.closest('.check').classList.toggle('is-checked', t.checked);
      return;
    }
    if (t.hasAttribute('data-daily')) {
      var s = dailyState();
      s.items[+t.getAttribute('data-daily')] = t.checked;
      store.set(K.daily, s);
      var w = document.getElementById('daily');
      if (w) {
        var idx = t.getAttribute('data-daily');
        w.outerHTML = dailyWidget();
        var again = app.querySelector('[data-daily="' + idx + '"]');
        if (again) again.focus();
      }
      if (s.items.every(Boolean)) track('daily_checklist_complete');
      return;
    }
    var scopeEl = t.closest('[data-scope]');
    if (!scopeEl) return;
    var scope = scopeEl.getAttribute('data-scope');
    var fs = t.closest('fieldset');

    if ((scope === 'cek1' || scope === 'cek2') && t.type === 'radio') {
      cek.answers[t.name] = t.value;
      cek.missing = cek.missing.filter(function (m) { return m !== t.name; });
      if (fs) fs.classList.remove('is-missing');
      var dn = document.getElementById('danger-now');
      if (scope === 'cek1') { syncFollowups(scopeEl); if (dn) dn.hidden = !anyDanger(); }
    } else if (scope === 'cek2' && t.type === 'checkbox' && t.name === 'skin') {
      var boxes = scopeEl.querySelectorAll('input[name="skin"]');
      if (t.value === 'normal' && t.checked) Array.prototype.forEach.call(boxes, function (b) { if (b.value !== 'normal') b.checked = false; });
      else if (t.value !== 'normal' && t.checked) Array.prototype.forEach.call(boxes, function (b) { if (b.value === 'normal') b.checked = false; });
      cek.skin = [];
      Array.prototype.forEach.call(boxes, function (b) {
        if (b.checked) cek.skin.push(b.value);
        var card = b.closest('.scard');
        if (card) card.classList.toggle('is-checked', b.checked);
      });
      if (cek.skin.length) {
        cek.skinError = false;
        var g = scopeEl.querySelector('.skin-wrap'), er = document.getElementById('skin-error');
        if (g) g.classList.remove('is-missing');
        if (er) er.hidden = true;
      }
    } else if (scope === 'survey' && (t.name === 'mudah' || t.name === 'paham')) {
      surveyDraft[t.name] = t.value;
      var err = document.getElementById('survey-error');
      if (err && surveyDraft.mudah && surveyDraft.paham) err.hidden = true;
    }
  }

  function onInput(e) {
    if (e.target.name === 'saran' && e.target.closest('[data-scope="survey"]')) surveyDraft.saran = e.target.value;
  }

  function onKeydown(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-action]')) {
      e.preventDefault();
      var fn = ACTIONS[e.target.getAttribute('data-action')];
      if (fn) fn(e.target, e);
    }
  }

  /* =========================================================
   *  UKURAN TEKS (A- / A+)
   * ======================================================= */
  var SCALES = [1, 1.125, 1.25];
  function applyFont(i) {
    i = Math.max(0, Math.min(SCALES.length - 1, i));
    document.documentElement.style.setProperty('--fs-scale', SCALES[i]);   // dikalikan ukuran dasar di CSS (HP sedikit lebih kecil)
    document.documentElement.style.fontSize = '';
    store.set(K.font, i);
    var dec = document.getElementById('font-dec'), inc = document.getElementById('font-inc');
    if (dec) dec.disabled = i === 0;
    if (inc) inc.disabled = i === SCALES.length - 1;
    return i;
  }

  /* =========================================================
   *  INISIALISASI
   * ======================================================= */
  function init() {
    if (!D.photos) D.photos = {};
    OLD_KEYS.forEach(store.del);
    var savedRole = store.get(K.role, 'pasien');
    if (savedRole !== 'pasien' && savedRole !== 'keluarga') store.set(K.role, 'keluarga');

    Array.prototype.forEach.call(document.querySelectorAll('[data-icon]'), function (el) {
      el.insertAdjacentHTML('afterbegin', ic(el.getAttribute('data-icon')));
    });

    var fi = store.get(K.font, 0);
    fi = applyFont(typeof fi === 'number' ? fi : 0);
    document.getElementById('font-dec').addEventListener('click', function () { fi = applyFont(fi - 1); toast('Ukuran teks: ' + Math.round(SCALES[fi] * 100) + '%'); });
    document.getElementById('font-inc').addEventListener('click', function () { fi = applyFont(fi + 1); toast('Ukuran teks: ' + Math.round(SCALES[fi] * 100) + '%'); });

    /* Hapus service worker sisa aplikasi lain di alamat yang sama */
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        if (!regs.length) return;
        Promise.all(regs.map(function (r) { return r.unregister(); })).then(function () {
          if (window.caches && caches.keys) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); });
        });
      }).catch(function () { /* abaikan */ });
    }
    if (/^https?:$/.test(location.protocol)) {
      var mf = document.createElement('link');
      mf.rel = 'manifest'; mf.href = 'manifest.webmanifest';
      document.head.appendChild(mf);
    }
    var yr = document.getElementById('year');
    if (yr) yr.textContent = new Date().getFullYear();

    document.addEventListener('click', onClick);
    app.addEventListener('change', onChange);
    app.addEventListener('input', onInput);
    app.addEventListener('keydown', onKeydown);
    window.addEventListener('hashchange', router);

    initAnalytics();
    router();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
