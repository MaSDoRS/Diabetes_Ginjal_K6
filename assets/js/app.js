/*
 * ============================================================
 *  CekKaki.id — Aplikasi utama (Vanilla JS, tanpa dependensi)
 *  Routing berbasis hash: #/  #/cek-kaki  #/cek-ginjal
 *  #/edukasi/<tab>  #/darurat  #/hasil
 * ============================================================
 */
(function () {
  'use strict';

  var CFG = window.CEKKAKI_CONFIG || {};
  var D = window.CEKKAKI_DATA;
  var app = document.getElementById('app');

  /* =========================================================
   *  UTILITAS
   * ======================================================= */
  var K = {
    role: 'ck_role',
    font: 'ck_fontscale',
    daily: 'ck_daily',
    foot: 'ck_foot_last',
    kidney: 'ck_kidney_last',
    history: 'ck_history',
    survey: 'ck_survey',
    photo: 'ck_photo_last'
  };

  var store = {
    get: function (k, def) {
      try {
        var v = localStorage.getItem(k);
        return v === null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* penyimpanan penuh / diblokir */ }
    },
    del: function (k) {
      try { localStorage.removeItem(k); } catch (e) { /* abaikan */ }
    }
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return iso; }
  }

  function getRole() {
    var r = store.get(K.role, 'pasien');
    return (r === 'keluarga' || r === 'kader') ? r : 'pasien';
  }

  function roleLabel(id) {
    for (var i = 0; i < D.roles.length; i++) if (D.roles[i].id === id) return D.roles[i].short;
    return 'Pasien';
  }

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
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return Promise.resolve(ok);
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, fallback);
    }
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
      u.defer = true;
      u.src = a.umamiSrc;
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
      if (window.umami && typeof window.umami.track === 'function') {
        window.umami.track(function (props) { props.url = p; props.title = document.title; return props; });
      }
    } catch (e) { /* abaikan */ }
  }

  /* =========================================================
   *  IKON (gaya Lucide, inline SVG)
   * ======================================================= */
  var ICONS = {
    'home': '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    'foot': '<path d="M8.6 21.5c-2.3 0-3.4-1.8-3.4-4.2 0-2.6 1.3-4.3 1.3-6.6C6.5 8.6 7 6.2 9.4 6.2c2.2 0 3 1.9 3 4.4 0 2.3-1 3.6-1 5.9 0 2.3.4 5-2.8 5z"/><circle cx="14.6" cy="4.3" r="1.5"/><circle cx="17.4" cy="6.2" r="1.2"/><circle cx="19" cy="9" r="1"/>',
    'kidney': '<path d="M9 3.5C5.6 3.5 4 7.2 4 11s1.6 9.5 5.2 9.5c2.4 0 3.1-2 3.1-3.9 0-1.6-1.4-2.4-1.4-4.6s1.6-2.7 1.6-4.4S11.6 3.5 9 3.5z"/><path d="M12.4 12h2.6a3 3 0 0 1 3 3v5.5"/>',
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
    'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'refresh': '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    'trash': '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    'printer': '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    'link': '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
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
    'star': '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    'ban': '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    'flask': '<path d="M9 3h6"/><path d="M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7 15h10"/>',
    'external': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    'heart': '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    'cpu': '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    'layers': '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    'target': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    'scan': '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>'
  };

  function ic(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }

  /* =========================================================
   *  ILUSTRASI SVG (telapak kaki)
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

  function illus(type) {
    var m = '';
    switch (type) {
      case 'kalus':
        m = '<ellipse cx="34" cy="88" rx="15" ry="10" fill="#FDE68A" stroke="#D97706" stroke-width="2.5"/>' +
          '<path d="M24 86h20M26 91h16" stroke="#D97706" stroke-width="2" stroke-linecap="round"/>' +
          '<ellipse cx="52" cy="190" rx="20" ry="13" fill="#FDE68A" stroke="#D97706" stroke-width="2.5"/>' +
          '<path d="M38 188h28M40 194h24" stroke="#D97706" stroke-width="2" stroke-linecap="round"/>';
        break;
      case 'eritema':
        m = '<circle cx="44" cy="100" r="34" fill="#EF4444" opacity=".14"/><circle cx="44" cy="100" r="24" fill="#EF4444" opacity=".22"/><circle cx="44" cy="100" r="14" fill="#DC2626" opacity=".35"/>';
        break;
      case 'lepuh':
        m = '<circle cx="66" cy="150" r="15" fill="#E0F2FE" stroke="#0284C7" stroke-width="3"/><circle cx="60" cy="144" r="4.5" fill="#fff"/>';
        break;
      case 'fisura':
        m = '<path d="M34 204l7-12 5 9 6-15 5 12 6-10 5 9" fill="none" stroke="#B45309" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 182l4 8M60 180l-3 9" stroke="#B45309" stroke-width="3" stroke-linecap="round"/>';
        break;
      case 'deformitas':
        m = '<ellipse cx="16" cy="92" rx="10" ry="13" fill="' + SKIN + '" stroke="#C2410C" stroke-width="3"/>' +
          '<circle cx="18" cy="90" r="24" fill="none" stroke="#C2410C" stroke-width="3" stroke-dasharray="6 5"/>' +
          '<ellipse cx="52" cy="34" rx="8" ry="10.5" fill="none" stroke="#C2410C" stroke-width="3.5"/>';
        break;
      case 'luka':
        m = '<ellipse cx="40" cy="96" rx="16" ry="12" fill="#DC2626"/><ellipse cx="40" cy="96" rx="8" ry="5" fill="#7F1D1D"/>';
        break;
      case 'nanah':
        m = '<circle cx="44" cy="100" r="34" fill="#EF4444" opacity=".2"/><circle cx="44" cy="100" r="22" fill="#EF4444" opacity=".3"/>' +
          '<ellipse cx="44" cy="100" rx="12" ry="9" fill="#D9F99D" stroke="#65A30D" stroke-width="3"/>';
        break;
      default:
        m = '';
    }
    var badge = type === 'normal'
      ? '<circle cx="92" cy="26" r="16" fill="#15803D"/><path d="m84 26 6 6 10-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
      : '';
    return '<svg class="illus" viewBox="0 0 120 120" role="img" aria-hidden="true" focusable="false">' +
      '<circle cx="60" cy="60" r="58" fill="#F0FDFA"/>' +
      '<g transform="translate(35 4) scale(.49)">' + footShape() + m + '</g>' + badge + '</svg>';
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
      var numb = interactive && footState.iptt[i];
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

  function disclaimer(compact) {
    return '<aside class="disclaimer' + (compact ? ' disclaimer--compact' : '') + '" role="note">' +
      '<div class="disclaimer__icon">' + ic('alert-triangle') + '</div><div>' +
      '<strong class="disclaimer__title">Disclaimer Medis</strong>' +
      '<p>CekKaki.id adalah alat bantu edukasi dan skrining awal mandiri, <strong>BUKAN alat diagnosis medis</strong> dan BUKAN pengganti pemeriksaan dokter atau tenaga kesehatan.</p>' +
      '<p>Jika Anda menemukan luka terbuka, nanah, bengkak kemerahan, atau demam, <strong>segera periksakan diri ke Puskesmas atau IGD rumah sakit terdekat.</strong></p>' +
      '</div></aside>';
  }

  function radio(name, val, label, checked) {
    return '<label class="option"><input type="radio" name="' + esc(name) + '" value="' + esc(val) + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="option__box"><span class="option__mark" aria-hidden="true"></span><span class="option__label">' + esc(label) + '</span></span></label>';
  }

  var MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Puskesmas atau Rumah Sakit terdekat');

  function emergencyButtons() {
    return '<div class="sos-actions">' +
      '<a class="btn btn-danger btn-lg" href="' + MAPS_URL + '" target="_blank" rel="noopener" data-track="maps">' + ic('map-pin') + ' Cari Puskesmas / RS Terdekat</a>' +
      '<a class="btn btn-danger-outline btn-lg" href="tel:119" data-track="call119">' + ic('phone') + ' Panggilan Darurat Medis (119)</a>' +
      '<button type="button" class="btn btn-wa btn-lg" data-action="share-wa">' + ic('chat') + ' Kirim Ringkasan ke WhatsApp</button>' +
      '</div>';
  }

  /* =========================================================
   *  HALAMAN: BERANDA
   * ======================================================= */
  function dailyState() {
    var s = store.get(K.daily, null);
    if (!s || s.date !== todayKey() || !Array.isArray(s.items)) {
      s = { date: todayKey(), items: [false, false, false, false] };
    }
    return s;
  }

  function dailyWidget() {
    var s = dailyState();
    var done = s.items.filter(Boolean).length;
    var pct = Math.round(done / 4 * 100);
    return '<div class="card daily" id="daily">' +
      '<div class="daily__head"><div><h2 class="h3">' + ic('list') + ' Checklist Kaki Harian</h2>' +
      '<p class="muted">Tersimpan di HP Anda & di-reset otomatis setiap hari.</p></div>' +
      '<div class="ring" style="--p:' + pct + '"><span>' + done + '/4</span></div></div>' +
      '<ul class="daily__list">' + D.dailyChecklist.map(function (t, i) {
        return '<li><label class="check' + (s.items[i] ? ' is-checked' : '') + '"><input type="checkbox" data-daily="' + i + '"' + (s.items[i] ? ' checked' : '') + '>' +
          '<span class="check__box" aria-hidden="true">' + ic('check') + '</span><span>' + esc(t) + '</span></label></li>';
      }).join('') + '</ul>' +
      (done === 4 ? '<p class="daily__done">' + ic('star') + ' Hebat! Semua kebiasaan baik hari ini sudah dilakukan.</p>' : '') +
      '</div>';
  }

  function renderHome() {
    var role = getRole();
    var foot = store.get(K.foot, null);
    var kid = store.get(K.kidney, null);

    var cards = [
      { l: 'A', cls: 'a', href: '#/cek-kaki', action: 'start-foot', icon: 'foot', t: 'Skrining Risiko Kaki', s: 'IWGDF • Tes sentuhan Ipswich • Inspeksi visual' },
      { l: 'B', cls: 'b', href: '#/cek-ginjal', icon: 'kidney', t: 'Cek Risiko Ginjal', s: 'Kesadaran risiko Penyakit Ginjal Diabetik (DKD)' },
      { l: 'C', cls: 'c', href: '#/edukasi', icon: 'book', t: 'Pusat Edukasi & Video', s: 'Tanda luka awal, alas kaki, ginjal, video pendek' },
      { l: 'D', cls: 'd', href: '#/darurat', icon: 'phone', t: 'Panduan Foto & Darurat', s: 'Cari Puskesmas, telepon 119, kirim ke WhatsApp' }
    ];
    var photoBanner = '<a class="ai-banner" href="#/foto-kaki">' +
      '<span class="ai-banner__icon">' + ic('camera') + '</span>' +
      '<span class="ai-banner__text"><span class="ai-banner__tag">BARU • Kecerdasan Buatan</span><strong>Cek Foto Kaki</strong>' +
      '<small>Foto atau unggah gambar kaki — sistem menandai area yang mirip ulkus, tingkat keparahan, dan nilai keyakinan. Foto tetap di HP Anda.</small></span>' +
      '<span class="ai-banner__go">' + ic('arrow-right') + '</span></a>';

    var last = '';
    if (foot || kid) {
      last = '<div class="card last-result"><h2 class="h3">' + ic('clock') + ' Hasil Terakhir Anda</h2><div class="last-result__grid">' +
        (foot ? '<a href="#/hasil" class="mini-risk risk--' + foot.category + '"><span>Kaki</span><strong>' + D.footResults[foot.category].label + '</strong><small>' + fmtDate(foot.date) + '</small></a>' : '') +
        (kid ? '<a href="#/hasil" class="mini-risk risk--' + kid.category + '"><span>Ginjal</span><strong>' + D.kidneyResults[kid.category].label + '</strong><small>' + fmtDate(kid.date) + '</small></a>' : '') +
        '</div><a class="btn btn-outline btn-block" href="#/hasil">' + ic('share') + ' Lihat Ringkasan & Bagikan</a></div>';
    }

    app.innerHTML =
      '<section class="hero"><div class="container hero__grid">' +
        '<div class="hero__text">' +
          '<span class="eyebrow">' + ic('shield') + ' Deteksi Dini Kaki & Ginjal Diabetik</span>' +
          '<h1 tabindex="-1">Cek Kaki 3 Menit Hari Ini, <span class="hl">Cegah Luka Diabetik</span> di Masa Depan.</h1>' +
          '<p class="lead">Panduan skrining mandiri risiko kaki & ginjal diabetik untuk pasien, keluarga, dan kader kesehatan. Gratis, tanpa login, dan berbasis riset medis.</p>' +
          '<div class="hero__cta">' +
            '<button type="button" class="btn btn-primary btn-lg" data-action="start-foot">Mulai Cek Risiko Kaki Sekarang ' + ic('arrow-right') + '</button>' +
            '<a class="btn btn-outline btn-lg" href="#/cek-ginjal">' + ic('kidney') + ' Cek Risiko Ginjal</a>' +
          '</div>' +
          '<ul class="trust"><li>' + ic('check') + ' Gratis</li><li>' + ic('check') + ' Tanpa login</li><li>' + ic('check') + ' Data tetap di HP Anda</li></ul>' +
        '</div>' +
        '<div class="hero__visual" aria-hidden="true"><div class="phone">' +
          '<div class="phone__top"><img src="assets/img/logo.svg" alt="" width="44" height="44"><div><strong>Skrining 3 Langkah</strong><small>± 3 menit</small></div></div>' +
          '<ol class="phone__steps">' +
            '<li><span>1</span><div><strong>Data Dasar</strong><small>Usia, lama DM, riwayat luka</small></div></li>' +
            '<li><span>2</span><div><strong>Tes Sentuhan Ipswich</strong><small>6 ujung jari kaki</small></div></li>' +
            '<li><span>3</span><div><strong>Inspeksi Visual</strong><small>Kalus, lepuh, luka, kemerahan</small></div></li>' +
          '</ol>' +
          '<div class="phone__levels"><span class="lv lv--rendah">Rendah</span><span class="lv lv--sedang">Sedang</span><span class="lv lv--tinggi">Tinggi</span><span class="lv lv--darurat">Darurat</span></div>' +
        '</div></div>' +
      '</div></section>' +

      '<section class="container section">' +
        '<div class="card role-box">' +
          '<h2 class="h3">Siapa yang menggunakan web ini?</h2>' +
          '<p class="muted">Pilihan ini menyesuaikan kalimat panduan di dalam skrining.</p>' +
          '<div class="role-pills" role="group" aria-label="Pilih peran pengguna">' +
            D.roles.map(function (r) {
              return '<button type="button" class="pill' + (r.id === role ? ' is-active' : '') + '" data-action="set-role" data-role="' + r.id + '" aria-pressed="' + (r.id === role) + '">' + ic(r.icon) + ' ' + esc(r.label) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="container section">' + disclaimer() + '</section>' +

      '<section class="container section"><h2 class="section-title">Menu Utama</h2><div class="menu-grid">' +
        cards.map(function (c) {
          var inner = '<span class="menu-card__letter">' + c.l + '</span><span class="menu-card__icon">' + ic(c.icon) + '</span>' +
            '<strong>' + c.t + '</strong><small>' + c.s + '</small><span class="menu-card__go">' + ic('arrow-right') + '</span>';
          return c.action
            ? '<button type="button" class="menu-card menu-card--' + c.cls + '" data-action="' + c.action + '">' + inner + '</button>'
            : '<a class="menu-card menu-card--' + c.cls + '" href="' + c.href + '">' + inner + '</a>';
        }).join('') +
      '</div>' + photoBanner + '</section>' +

      '<section class="container section two-col">' + dailyWidget() + (last || nyekerCard()) + '</section>' +

      '<section class="container section"><h2 class="section-title">Dasar Ilmiah: 6 Systematic Literature Review</h2>' +
        '<p class="muted section-sub">Setiap fitur CekKaki.id diturunkan dari sintesis bukti ilmiah + panduan IWGDF & KDIGO.</p>' +
        '<div class="slr-grid">' + D.slr.map(function (s, i) {
          return '<details class="slr"><summary><span class="slr__num">' + (i + 1) + '</span><span>' + esc(s.title) + '</span>' + ic('chevron-right', 'slr__chev') + '</summary>' +
            '<div class="slr__body"><p><strong>Temuan:</strong> ' + esc(s.finding) + '</p><p><strong>Di CekKaki.id:</strong> ' + esc(s.impl) + '</p></div></details>';
        }).join('') + '</div>' +
      '</section>';
  }

  function nyekerCard() {
    return '<div class="card fact-card"><span class="fact-card__tag">' + ic('info') + ' Fakta Riset</span>' +
      '<h2 class="h3">Jangan Nyeker di Dalam Rumah!</h2>' +
      '<p>Pasien diabetes paling sering melepas alas kaki justru saat di dalam rumah — padahal mayoritas langkah harian terjadi di rumah.</p>' +
      '<a class="btn btn-outline btn-block" href="#/edukasi/alas-kaki">Panduan Alas Kaki Aman ' + ic('arrow-right') + '</a></div>';
  }

  /* =========================================================
   *  HALAMAN: CEK KAKI (WIZARD 3 LANGKAH)
   * ======================================================= */
  function newFootState() {
    return { step: 1, answers: {}, iptt: [false, false, false, false, false, false], ipttSkipped: false, visual: [], missing: [], visualError: false, result: null };
  }
  var footState = newFootState();

  function stepper(cur) {
    var names = ['Data Dasar', 'Tes Sentuhan', 'Inspeksi Visual'];
    return '<div class="stepper" aria-label="Langkah ' + cur + ' dari 3">' +
      '<p class="stepper__text">Langkah <strong>' + cur + '</strong> dari 3</p>' +
      '<div class="stepper__bar"><span style="width:' + Math.round(cur / 3 * 100) + '%"></span></div>' +
      '<ol class="stepper__steps">' + names.map(function (n, i) {
        var st = i + 1 < cur ? 'is-done' : (i + 1 === cur ? 'is-current' : '');
        return '<li class="' + st + '"><span>' + (i + 1 < cur ? ic('check') : (i + 1)) + '</span>' + n + '</li>';
      }).join('') + '</ol></div>';
  }

  function renderFoot() {
    if (footState.step === 'result' && footState.result) return renderFootResult();
    var role = getRole();
    var body = footState.step === 1 ? footStep1(role) : footState.step === 2 ? footStep2(role) : footStep3(role);
    app.innerHTML = pageHead({
      badge: ic('foot') + ' Modul 1 • IWGDF',
      title: 'Skrining Risiko Kaki Mandiri',
      sub: 'Ikuti 3 langkah singkat. Sedang mengisi sebagai: <strong>' + roleLabel(role) + '</strong> <a href="#/" class="link-inline">(ubah)</a>'
    }) + '<div class="container section narrow">' + stepper(footState.step) + body + '</div>';
  }

  function footStep1(role) {
    return '<div class="card form-card">' +
      '<h2 class="h3">' + ic('clipboard') + ' Langkah 1: Data Dasar & Riwayat Klinis</h2>' +
      '<p class="muted">Jawab 5 pertanyaan singkat berikut.</p>' +
      '<form data-scope="foot1" novalidate onsubmit="return false">' +
      D.footQuestions.map(function (q, i) {
        var miss = footState.missing.indexOf(q.id) > -1;
        return '<fieldset class="q' + (miss ? ' is-missing' : '') + '" id="q-' + q.id + '">' +
          '<legend><span class="q__num">' + (i + 1) + '</span><span>' + esc(q.label[role]) + '</span></legend>' +
          '<div class="options' + (q.options.length === 2 ? ' options--2' : '') + '">' +
          q.options.map(function (o) { return radio(q.id, o[0], o[1], footState.answers[q.id] === o[0]); }).join('') +
          '</div><p class="q__error">' + ic('alert-circle') + ' Mohon pilih salah satu jawaban.</p></fieldset>';
      }).join('') +
      '</form></div>' +
      '<div class="wizard-nav"><a class="btn btn-ghost" href="#/">' + ic('arrow-left') + ' Beranda</a>' +
      '<button type="button" class="btn btn-primary" data-action="foot-next">Lanjut ' + ic('arrow-right') + '</button></div>';
  }

  function ipttStatus() {
    var n = footState.iptt.filter(Boolean).length;
    return '<div class="iptt__status ' + (n >= 2 ? 'is-bad' : 'is-ok') + '" id="iptt-status" aria-live="polite">' +
      ic(n >= 2 ? 'alert-triangle' : 'check-circle') + '<span><strong>' + n + ' dari 6</strong> titik tidak terasa — ' +
      (n >= 2 ? 'indikasi gangguan sensasi pelindung (mati rasa).' : 'sensasi dalam batas normal.') + '</span></div>';
  }

  function footStep2(role) {
    var intro = {
      pasien: 'Tes ini membutuhkan bantuan orang lain. Minta keluarga atau pendamping menyentuh ujung jari kaki Anda, sementara Anda berbaring rileks dan menutup mata.',
      keluarga: 'Minta anggota keluarga Anda berbaring rileks tanpa alas kaki dan kaus kaki, lalu tutup mata. Anda yang akan menyentuh ujung jari kakinya.',
      kader: 'Minta pasien berbaring atau duduk santai tanpa alas kaki dan kaus kaki, lalu tutup mata. Lakukan sentuhan ringan sesuai urutan nomor.'
    }[role];
    return '<div class="card form-card">' +
      '<h2 class="h3">' + ic('hand') + ' Langkah 2: Tes Sensasi Mandiri — Ipswich Touch Test</h2>' +
      '<p class="callout">' + ic('info') + '<span>' + intro + '</span></p>' +
      '<ol class="guide-list">' + D.ipttGuide.map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ol>' +
      '<div class="iptt">' +
        '<figure class="iptt__figure">' + ipttSvg(true) + '<figcaption>Tampak dari atas (seperti pasien melihat kakinya sendiri). Ketuk nomor untuk menandai.</figcaption></figure>' +
        '<div class="iptt__controls">' +
          '<p class="iptt__hint">Ketuk titik yang <strong>TIDAK TERASA</strong> oleh pasien. Biarkan hijau bila terasa.</p>' +
          '<div class="toe-grid">' + D.ipttPoints.map(function (p, i) {
            var numb = footState.iptt[i];
            return '<button type="button" class="toe-btn' + (numb ? ' is-numb' : '') + '" data-action="toggle-toe" data-idx="' + i + '" aria-pressed="' + numb + '">' +
              '<span class="toe-btn__num">' + (i + 1) + '</span><span class="toe-btn__text"><strong>' + p.label + '</strong>' +
              '<small>' + (numb ? 'Tidak terasa' : 'Terasa') + '</small></span>' + ic(numb ? 'x' : 'check', 'toe-btn__ic') + '</button>';
          }).join('') + '</div>' +
          ipttStatus() +
        '</div>' +
      '</div></div>' +
      '<div class="skip-box">' + ic('user') + '<div><strong>Saya memeriksa sendiri / tidak ada pendamping</strong>' +
        '<p>Tes ini tidak bisa dilakukan sendiri. Anda bisa melewatinya dan meminta tes monofilamen di Puskesmas.</p>' +
        '<button type="button" class="btn btn-outline" data-action="iptt-skip">Lewati ke Langkah 3 ' + ic('arrow-right') + '</button></div></div>' +
      '<div class="wizard-nav"><button type="button" class="btn btn-ghost" data-action="foot-back">' + ic('arrow-left') + ' Kembali</button>' +
      '<button type="button" class="btn btn-primary" data-action="foot-next">Tes Selesai, Lanjut ' + ic('arrow-right') + '</button></div>';
  }

  function updateIpttUI() {
    var n = footState.iptt;
    Array.prototype.forEach.call(app.querySelectorAll('.toe-btn'), function (b) {
      var i = +b.getAttribute('data-idx');
      b.classList.toggle('is-numb', n[i]);
      b.setAttribute('aria-pressed', String(n[i]));
      b.querySelector('small').textContent = n[i] ? 'Tidak terasa' : 'Terasa';
      var old = b.querySelector('.toe-btn__ic');
      if (old) old.outerHTML = ic(n[i] ? 'x' : 'check', 'toe-btn__ic');
    });
    Array.prototype.forEach.call(app.querySelectorAll('.toe-pt'), function (g) {
      var i = +g.getAttribute('data-idx');
      g.classList.toggle('is-numb', n[i]);
    });
    var st = document.getElementById('iptt-status');
    if (st) st.outerHTML = ipttStatus();
  }

  function footStep3(role) {
    var intro = {
      pasien: 'Periksa punggung kaki, telapak kaki (pakai cermin atau minta bantuan keluarga), dan sela-sela jari di tempat yang terang.',
      keluarga: 'Periksa punggung kaki, telapak kaki, dan sela-sela jari anggota keluarga Anda di tempat yang terang.',
      kader: 'Periksa punggung kaki, telapak kaki, dan sela-sela jari pasien di tempat yang terang.'
    }[role];
    return '<div class="card form-card">' +
      '<h2 class="h3">' + ic('eye') + ' Langkah 3: Inspeksi Visual Mandiri</h2>' +
      '<p class="callout">' + ic('sun') + '<span>' + intro + ' <strong>Centang semua kondisi yang ditemukan</strong> pada kedua kaki.</span></p>' +
      '<form data-scope="foot3" novalidate onsubmit="return false"><div class="visual-grid' + (footState.visualError ? ' is-missing' : '') + '">' +
      D.visualItems.map(function (v) {
        var on = footState.visual.indexOf(v.id) > -1;
        return '<label class="vcard vcard--' + v.flag + (on ? ' is-checked' : '') + '">' +
          '<input type="checkbox" name="visual" value="' + v.id + '"' + (on ? ' checked' : '') + '>' +
          '<span class="vcard__illus">' + illus(v.illus) + '</span>' +
          '<span class="vcard__text"><strong>' + esc(v.title) + '</strong><small>' + esc(v.desc) + '</small>' +
          (v.flag === 'darurat' ? '<em class="tag tag--darurat">' + ic('alert-triangle') + ' Tanda darurat</em>' : '') + '</span>' +
          '<span class="vcard__check" aria-hidden="true">' + ic('check') + '</span></label>';
      }).join('') +
      '</div><p class="q__error q__error--block">' + ic('alert-circle') + ' Centang minimal satu pilihan (pilih "Tidak Ada Kelainan Visual" bila kaki tampak normal).</p></form></div>' +
      '<div class="wizard-nav"><button type="button" class="btn btn-ghost" data-action="foot-back">' + ic('arrow-left') + ' Kembali</button>' +
      '<button type="button" class="btn btn-primary" data-action="foot-finish">Lihat Hasil ' + ic('arrow-right') + '</button></div>';
  }

  function computeFoot(s) {
    var a = s.answers, v = s.visual;
    var has = function (id) { return v.indexOf(id) > -1; };
    var notFelt = s.ipttSkipped ? 0 : s.iptt.filter(Boolean).length;
    var lops = !s.ipttSkipped && notFelt >= 2;
    var seringKebas = a.kesemutan === 'sering';
    var matiRasa = lops || seringKebas;
    var reasons = [], notes = [];

    if (has('luka')) reasons.push('Ditemukan luka terbuka / borok');
    if (has('nanah')) reasons.push('Ditemukan tanda infeksi: nanah, bau, atau bengkak merah panas');
    if (a.riwayatLuka === 'ya') reasons.push('Ada riwayat luka kaki diabetik sebelumnya');
    if (a.amputasi === 'ya') reasons.push('Ada riwayat amputasi jari atau kaki');
    if (has('lepuh')) reasons.push('Ditemukan lepuh (blister)');
    if (has('deformitas')) reasons.push('Ditemukan perubahan bentuk kaki (deformitas)');
    if (lops) reasons.push(notFelt + ' dari 6 titik tes sentuhan tidak terasa (gangguan sensasi pelindung / LOPS)');
    if (seringKebas) reasons.push('Sering merasa kesemutan, baal, atau tertusuk jarum di kaki');
    if (has('kalus')) reasons.push('Ditemukan kalus (kapalan tebal) atau kulit retak');
    if (has('eritema')) reasons.push('Ditemukan kemerahan yang menetap');

    var cat;
    if (has('luka') || has('nanah')) cat = 'darurat';
    else if (a.riwayatLuka === 'ya' || a.amputasi === 'ya' || has('lepuh') || has('deformitas') || (matiRasa && has('kalus'))) cat = 'tinggi';
    else if (matiRasa || has('kalus') || has('eritema')) cat = 'sedang';
    else cat = 'rendah';

    if (cat === 'rendah') {
      reasons.push(s.ipttSkipped ? 'Tidak ada keluhan kebas yang sering' : 'Sensasi kaki normal pada tes sentuhan (' + notFelt + ' dari 6 titik tidak terasa)');
      reasons.push('Tidak ada riwayat luka atau amputasi');
      reasons.push('Tidak ditemukan kelainan visual');
    }
    if (s.ipttSkipped) notes.push('Tes sentuhan (Ipswich) belum dilakukan. Minta bantuan keluarga untuk mengulanginya, atau minta tes monofilamen 10-g di Puskesmas.');
    if (a.kesemutan === 'kadang') notes.push('Anda kadang merasa kesemutan/baal. Sampaikan keluhan ini kepada dokter saat kontrol.');
    if (a.lamaDM === '>10' && cat !== 'darurat') notes.push('Menyandang diabetes lebih dari 10 tahun meningkatkan risiko gangguan saraf — lakukan pemeriksaan kaki rutin di Puskesmas.');

    return {
      category: cat, date: new Date().toISOString(), role: getRole(),
      answers: a, ipttSkipped: s.ipttSkipped, notFelt: notFelt, ipttNumb: s.iptt.slice(), lops: lops, matiRasa: matiRasa,
      visual: v.slice(), reasons: reasons, notes: notes
    };
  }

  function ipttText(f) {
    if (f.ipttSkipped) return 'Tidak dilakukan (tidak ada pendamping)';
    var t = f.notFelt + ' dari 6 titik tidak terasa';
    if (f.notFelt > 0) {
      var names = [];
      f.ipttNumb.forEach(function (n, i) { if (n) names.push(D.ipttPoints[i].label.toLowerCase()); });
      t += ' (' + names.join(', ') + ')';
    }
    return t + (f.lops ? ' — gangguan sensasi pelindung' : ' — normal');
  }

  function visualText(f) {
    var names = [];
    D.visualItems.forEach(function (v) { if (f.visual.indexOf(v.id) > -1) names.push(v.title); });
    return names.length ? names.join('; ') : '-';
  }

  function addHistory(type, res) {
    var h = store.get(K.history, []);
    if (!Array.isArray(h)) h = [];
    h.unshift({ type: type, category: res.category, date: res.date });
    store.set(K.history, h.slice(0, 20));
  }

  function renderFootResult() {
    var r = footState.result, c = D.footResults[r.category];
    var eduLink = c.edu === 'darurat' ? '#/darurat' : '#/edukasi/' + c.edu;
    app.innerHTML = pageHead({ badge: ic('foot') + ' Hasil Skrining Kaki', title: 'Hasil & Rekomendasi IWGDF', sub: 'Diperiksa pada ' + fmtDate(r.date) }) +
      '<div class="container section narrow">' +
      '<article class="risk-card risk--' + r.category + '">' +
        '<header class="risk-card__head">' + ic(c.icon) + '<div><span class="risk-card__label">' + c.label + '</span><span class="risk-card__sub">' + c.sub + '</span></div></header>' +
        '<div class="risk-card__body"><h2>' + c.title + '</h2><h3>Aksi wajib:</h3>' +
        '<ol class="action-list">' + c.actions.map(function (a) { return '<li>' + a + '</li>'; }).join('') + '</ol>' +
        (r.category === 'darurat' ? emergencyButtons() : '') + '</div>' +
      '</article>' +
      '<div class="card"><h2 class="h3">' + ic('clipboard') + ' Dasar hasil ini</h2>' +
        '<ul class="reason-list">' + r.reasons.map(function (x) { return '<li>' + ic('chevron-right') + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
        '<dl class="kv"><div><dt>Tes sentuhan (IpTT)</dt><dd>' + esc(ipttText(r)) + '</dd></div><div><dt>Temuan visual</dt><dd>' + esc(visualText(r)) + '</dd></div></dl>' +
        (r.notes.length ? '<div class="notes">' + r.notes.map(function (n) { return '<p>' + ic('info') + '<span>' + esc(n) + '</span></p>'; }).join('') + '</div>' : '') +
      '</div>' +
      disclaimer(true) +
      '<div class="action-grid">' +
        '<a class="btn btn-primary btn-lg" href="#/hasil">' + ic('share') + ' Ringkasan, Unduh & Bagikan</a>' +
        '<a class="btn btn-outline btn-lg" href="#/cek-ginjal">' + ic('kidney') + ' Lanjut Cek Risiko Ginjal</a>' +
        '<a class="btn btn-outline btn-lg" href="' + eduLink + '">' + ic('book') + ' Pelajari Perawatannya</a>' +
        '<button type="button" class="btn btn-ghost btn-lg" data-action="foot-restart">' + ic('refresh') + ' Ulangi Skrining</button>' +
      '</div></div>';
  }

  /* =========================================================
   *  HALAMAN: CEK GINJAL
   * ======================================================= */
  var kidneyState = { answers: {}, missing: [], result: null };

  function renderKidney() {
    if (kidneyState.result) return renderKidneyResult();
    var a = kidneyState.answers;
    if (!a.lama) {
      var foot = store.get(K.foot, null);
      var fl = (footState.answers && footState.answers.lamaDM) || (foot && foot.answers && foot.answers.lamaDM);
      if (fl === '<5' || fl === '5-10' || fl === '>10') a.lama = fl;
    }
    app.innerHTML = pageHead({
      badge: ic('kidney') + ' Modul 2 • KDIGO',
      title: 'Cek Kesadaran Risiko Ginjal Diabetik',
      sub: 'Penyakit ginjal diabetik (DKD) sering berkembang tanpa gejala. Isi berdasarkan hasil pemeriksaan rutin terakhir Anda.'
    }) +
      '<div class="container section narrow"><div class="card form-card">' +
      '<form data-scope="kidney" novalidate onsubmit="return false">' +
      D.kidneyQuestions.map(function (q) {
        var miss = kidneyState.missing.indexOf(q.id) > -1;
        return '<fieldset class="q' + (miss ? ' is-missing' : '') + '" id="q-' + q.id + '">' +
          '<legend><span class="q__num">' + q.num + '</span><span>' + esc(q.title) + (q.optional ? ' <em class="opt">opsional</em>' : '') + '</span></legend>' +
          '<p class="q__help">' + esc(q.help) + '</p>' +
          '<div class="options' + (q.options.length === 2 ? ' options--2' : '') + '">' +
          q.options.map(function (o) { return radio(q.id, o[0], o[1], a[q.id] === o[0]); }).join('') +
          '</div><p class="q__error">' + ic('alert-circle') + ' Mohon pilih salah satu jawaban.</p></fieldset>';
      }).join('') +
      '</form></div>' +
      '<div class="wizard-nav"><a class="btn btn-ghost" href="#/">' + ic('arrow-left') + ' Beranda</a>' +
      '<button type="button" class="btn btn-primary" data-action="kidney-submit">Lihat Hasil ' + ic('arrow-right') + '</button></div></div>';
  }

  function computeKidney(a) {
    var f = [], notes = [];
    if (a.hba1c === '>8') f.push('HbA1c di atas 8%');
    if (a.td === 'tinggi') f.push('Tekanan darah 140/90 atau lebih / minum obat hipertensi');
    if (a.lama === '5-10' || a.lama === '>10') f.push('Menyandang diabetes 5 tahun atau lebih');
    if (a.protein === 'ya') f.push('Urin sering berbusa / pernah ada protein di urin');
    if (a.lab === 'abnormal') f.push('Hasil lab eGFR di bawah 60 atau UACR 30 mg/g ke atas');

    if (a.hba1c === 'belum') notes.push('Anda belum cek HbA1c dalam 6 bulan terakhir. Minta pemeriksaan HbA1c saat kontrol berikutnya.');
    if (a.hba1c === '7-8') notes.push('HbA1c Anda sedikit di atas target (<7%). Diskusikan pengaturan gula darah dengan dokter.');
    if (a.td === 'sedikit') notes.push('Tekanan darah Anda sedikit di atas target (<130/80). Kurangi garam dan cek tensi rutin.');
    if (a.lab === 'abnormal') notes.push('Hasil lab Anda sudah menunjukkan tanda gangguan ginjal. Pastikan kontrol rutin ke dokter untuk penanganan lanjutan.');
    if (!a.lab || a.lab === 'tidak') notes.push('Belum punya hasil eGFR/UACR? Minta pemeriksaan ini minimal 1 kali setahun di Puskesmas/Prolanis.');

    return { category: f.length ? 'tinggi' : 'rendah', factors: f, notes: notes, answers: a, date: new Date().toISOString() };
  }

  function kidneyAnswerText(a) {
    var out = [];
    D.kidneyQuestions.forEach(function (q) {
      var v = a[q.id];
      var label = '-';
      q.options.forEach(function (o) { if (o[0] === v) label = o[1]; });
      if (q.optional && !v) label = 'Tidak diisi';
      out.push([q.title, label]);
    });
    return out;
  }

  function renderKidneyResult() {
    var r = kidneyState.result, c = D.kidneyResults[r.category];
    app.innerHTML = pageHead({ badge: ic('kidney') + ' Hasil Cek Ginjal', title: 'Hasil Kesadaran Risiko Ginjal', sub: 'Diperiksa pada ' + fmtDate(r.date) }) +
      '<div class="container section narrow">' +
      '<article class="risk-card risk--' + r.category + '">' +
        '<header class="risk-card__head">' + ic(c.icon) + '<div><span class="risk-card__label">' + c.label + '</span><span class="risk-card__sub">' + c.sub + '</span></div></header>' +
        '<div class="risk-card__body"><h2>' + c.title + '</h2><p class="risk-card__text">' + c.text + '</p>' +
        (r.factors.length ? '<h3>Faktor risiko yang ditemukan:</h3><ul class="reason-list">' + r.factors.map(function (x) { return '<li>' + ic('alert-circle') + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' : '') +
        '</div>' +
      '</article>' +
      (r.notes.length ? '<div class="card notes">' + r.notes.map(function (n) { return '<p>' + ic('info') + '<span>' + esc(n) + '</span></p>'; }).join('') + '</div>' : '') +
      '<div class="card"><h2 class="h3">' + ic('flask') + ' Pemeriksaan lab yang perlu diminta</h2>' +
        '<div class="lab-grid"><div class="lab"><strong>eGFR</strong><span>Tes darah — menilai kemampuan ginjal menyaring darah. Normal ≥ 60.</span></div>' +
        '<div class="lab"><strong>UACR</strong><span>Tes urin — mendeteksi kebocoran albumin, tanda paling awal kerusakan ginjal. Normal &lt; 30 mg/g.</span></div></div>' +
        '<dl class="kv">' + kidneyAnswerText(r.answers).map(function (p) { return '<div><dt>' + esc(p[0]) + '</dt><dd>' + esc(p[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '</div>' +
      disclaimer(true) +
      '<div class="action-grid">' +
        '<a class="btn btn-primary btn-lg" href="#/hasil">' + ic('share') + ' Ringkasan, Unduh & Bagikan</a>' +
        '<a class="btn btn-outline btn-lg" href="#/edukasi/ginjal">' + ic('book') + ' Cara Melindungi Ginjal</a>' +
        '<button type="button" class="btn btn-outline btn-lg" data-action="start-foot">' + ic('foot') + ' Skrining Risiko Kaki</button>' +
        '<button type="button" class="btn btn-ghost btn-lg" data-action="kidney-restart">' + ic('refresh') + ' Ulangi Cek Ginjal</button>' +
      '</div></div>';
  }

  /* =========================================================
   *  HALAMAN: EDUKASI & VIDEO
   * ======================================================= */
  function renderEdu(r) {
    var ids = D.eduTabs.map(function (t) { return t.id; });
    var tab = ids.indexOf(r.sub) > -1 ? r.sub : 'tanda';
    var panel = { 'tanda': eduSigns, 'cara-cek': eduCheck, 'alas-kaki': eduFootwear, 'ginjal': eduKidney, 'video': eduVideo }[tab]();
    app.innerHTML = pageHead({ badge: ic('book') + ' Modul 3', title: 'Pusat Edukasi & Video', sub: 'Materi ringkas berbasis 6 Systematic Literature Review — mudah dipahami pasien dan keluarga.' }) +
      '<div class="container section">' +
      '<nav class="tabs" aria-label="Topik edukasi"><div class="tabs__scroll">' + D.eduTabs.map(function (t) {
        return '<a href="#/edukasi/' + t.id + '" class="tab' + (t.id === tab ? ' is-active' : '') + '"' + (t.id === tab ? ' aria-current="page"' : '') + '>' + ic(t.icon) + ' ' + t.label + '</a>';
      }).join('') + '</div></nav>' +
      '<div class="tab-panel" id="tab-panel">' + panel + '</div></div>';
  }

  function eduSigns() {
    return '<h2 class="section-title">Mengenal 6 Tanda Bahaya Luka Awal</h2>' +
      '<p class="muted section-sub">Kenali sejak dini. Luka kaki diabetik sering diawali tanda kecil yang dianggap sepele.</p>' +
      '<div class="sign-grid">' + D.eduSigns.map(function (s, i) {
        return '<article class="sign' + (s.danger ? ' sign--danger' : '') + '">' +
          '<div class="sign__head">' + illus(s.illus) + '<h3><span>' + (i + 1) + '</span>' + esc(s.title) + '</h3></div>' +
          '<p class="sign__ciri"><strong>Ciri:</strong> ' + esc(s.ciri) + '</p>' +
          '<div class="do"><span>' + ic('check') + ' Boleh</span><p>' + esc(s.boleh) + '</p></div>' +
          '<div class="dont"><span>' + ic('ban') + ' Dilarang</span><p>' + esc(s.dilarang) + '</p></div>' +
          '</article>';
      }).join('') + '</div>' +
      '<div class="cta-strip"><div><strong>Menemukan salah satu tanda di atas?</strong><p>Lakukan skrining 3 menit untuk mengetahui tingkat risikonya.</p></div>' +
      '<button type="button" class="btn btn-primary" data-action="start-foot">Mulai Skrining Kaki ' + ic('arrow-right') + '</button></div>';
  }

  function eduCheck() {
    return '<h2 class="section-title">Rutinitas Cek Kaki 5 Menit Setiap Malam</h2>' +
      '<div class="steps-row">' + D.nightRoutine.map(function (s, i) {
        return '<article class="step-card"><span class="step-card__num">Langkah ' + (i + 1) + '</span>' +
          '<span class="step-card__icon">' + ic(s.icon) + '</span><h3>' + s.title + '</h3><p>' + s.text + '</p></article>';
      }).join('') + '</div>' +
      '<div class="card iptt-edu"><div class="iptt-edu__text">' +
        '<span class="eyebrow">' + ic('hand') + ' Ipswich Touch Test</span>' +
        '<h2 class="h3">Cara Tes Saraf Kaki di Rumah — Cukup 1 Menit, Tanpa Alat</h2>' +
        '<ol class="guide-list">' + D.ipttGuide.map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ol>' +
        '<p class="callout">' + ic('info') + '<span>Jika <strong>2 titik atau lebih tidak terasa</strong>, ada indikasi gangguan sensasi pelindung. Tetap lakukan <strong>tes monofilamen 10-g</strong> rutin di Puskesmas karena memerlukan alat terkalibrasi dan teknik pemeriksa yang tepat.</span></p>' +
        '<button type="button" class="btn btn-primary" data-action="start-foot">Coba Panduan Interaktif ' + ic('arrow-right') + '</button>' +
      '</div><figure class="iptt-edu__fig">' + ipttSvg(false) + '<figcaption>Urutan nomor 1–6 titik sentuh.</figcaption></figure></div>';
  }

  function eduFootwear() {
    var p = D.pressurePoints[ppActive];
    return '<div class="fact-banner">' + ic('alert-triangle') + '<div><strong class="fact-banner__title">Fakta penting dari riset: bahaya jalan nyeker di dalam rumah</strong>' +
      '<p>Pasien diabetes paling sering melepas alas kaki justru saat berada di dalam rumah, padahal mayoritas langkah harian terjadi di rumah.</p>' +
      '<p><strong>Solusi praktis:</strong> sediakan 1 pasang sandal khusus dalam rumah yang bersih, empuk, dan bersol rata agar telapak kaki tetap terlindungi 24 jam.</p></div></div>' +
      '<div class="card pressure"><div class="pressure__map">' + pressureSvg() + '</div>' +
        '<div class="pressure__info"><span class="eyebrow">' + ic('activity') + ' Peta Interaktif</span>' +
        '<h2 class="h3">4 Titik Rawan Tekanan Tinggi</h2><p class="muted">Ketuk nomor pada telapak kaki untuk melihat penjelasan.</p>' +
        '<div class="pp-list">' + D.pressurePoints.map(function (x, i) {
          return '<button type="button" class="pp-item' + (i === ppActive ? ' is-active' : '') + '" data-action="pp" data-idx="' + i + '"><span>' + (i + 1) + '</span>' + esc(x.name) + '</button>';
        }).join('') + '</div>' +
        '<div class="pp-detail" id="pp-detail" aria-live="polite"><strong>' + esc(p.name) + '</strong><p>' + esc(p.text) + '</p></div>' +
        '<p class="small muted">Riset insole medis (struktur gyroid) menunjukkan distribusi beban/offloading dapat menurunkan tekanan puncak 20–30% hingga di bawah ambang kritis luka.</p>' +
      '</div></div>' +
      '<div class="two-col">' +
        '<div class="card list-card list-card--good"><h2 class="h3">' + ic('check-circle') + ' Ciri Alas Kaki & Insole Aman</h2><ul>' +
          D.footwearGood.map(function (x) { return '<li>' + ic('check') + '<span>' + x + '</span></li>'; }).join('') + '</ul></div>' +
        '<div class="card list-card list-card--bad"><h2 class="h3">' + ic('ban') + ' Hindari</h2><ul>' +
          D.footwearBad.map(function (x) { return '<li>' + ic('x') + '<span>' + x + '</span></li>'; }).join('') + '</ul></div>' +
      '</div>';
  }

  function eduKidney() {
    return '<h2 class="section-title">Lindungi Ginjal Anda Sejak Dini</h2>' +
      '<p class="muted section-sub">Penyakit ginjal diabetik sering datang tanpa rasa sakit sama sekali. Kenali target amannya.</p>' +
      '<div class="target-grid">' + D.kidneyTargets.map(function (t) {
        return '<div class="target">' + ic(t.icon) + '<strong>' + esc(t.value) + '</strong><span>' + esc(t.label) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="two-col">' +
        '<div class="card"><h2 class="h3">' + ic('flask') + ' Cek Lab Fungsi Ginjal</h2>' +
          '<div class="lab-grid lab-grid--stack"><div class="lab"><strong>eGFR (darah)</strong><span>Menilai seberapa baik ginjal menyaring darah. Nilai di bawah 60 menandakan fungsi ginjal menurun.</span></div>' +
          '<div class="lab"><strong>UACR (urin)</strong><span>Rasio albumin-kreatinin urin. Nilai 30 mg/g atau lebih adalah tanda awal kebocoran ginjal.</span></div></div>' +
          '<p class="small muted">Lakukan minimal 1 kali setahun — bisa diminta saat kontrol Prolanis/Puskesmas.</p></div>' +
        '<div class="card list-card list-card--bad"><h2 class="h3">' + ic('alert-triangle') + ' Waspada Obat Pereda Nyeri</h2>' +
          '<p>Hindari penggunaan rutin obat anti-nyeri (NSAID) atau jamu pegal linu yang tidak jelas kandungannya tanpa pengawasan dokter, karena dapat memperberat kerja ginjal.</p>' +
          '<ul><li>' + ic('x') + '<span>Minum obat nyeri setiap hari tanpa resep</span></li><li>' + ic('x') + '<span>Jamu/obat "pegal linu" tanpa izin edar jelas</span></li><li class="is-ok">' + ic('check') + '<span>Tanyakan dulu ke dokter/apoteker</span></li></ul></div>' +
      '</div>' +
      '<div class="cta-strip"><div><strong>Seberapa besar risiko ginjal Anda?</strong><p>Isi 5 pertanyaan singkat berdasarkan hasil cek rutin.</p></div>' +
      '<a class="btn btn-primary" href="#/cek-ginjal">Cek Risiko Ginjal ' + ic('arrow-right') + '</a></div>';
  }

  function parseVideo(url) {
    if (!url) return null;
    var yt = url.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})/);
    if (yt) return { kind: 'youtube', id: yt[1], url: url };
    if (/tiktok\.com/i.test(url)) return { kind: 'tiktok', url: url };
    if (/instagram\.com/i.test(url)) return { kind: 'instagram', url: url };
    return { kind: 'link', url: url };
  }

  function eduVideo() {
    var urls = CFG.videoUrls || [];
    var soc = CFG.social || {};
    var socialBtns = ['tiktok', 'instagram', 'youtube'].filter(function (k) { return soc[k]; }).map(function (k) {
      var n = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' }[k];
      return '<a class="btn btn-outline" href="' + esc(soc[k]) + '" target="_blank" rel="noopener">' + ic('external') + ' Ikuti di ' + n + '</a>';
    }).join('');
    return '<h2 class="section-title">Galeri 5 Video Pendek</h2>' +
      '<p class="muted section-sub">Tonton dan bagikan ke keluarga — tersedia juga di TikTok, Instagram Reels, dan YouTube Shorts.</p>' +
      (socialBtns ? '<div class="social-row">' + socialBtns + '</div>' : '') +
      '<div class="video-grid">' + D.videos.map(function (v, i) {
        var pv = parseVideo(urls[i]);
        var media;
        if (pv && pv.kind === 'youtube') {
          media = '<button type="button" class="video__thumb" data-action="play-video" data-yt="' + pv.id + '" aria-label="Putar video: ' + esc(v.title) + '">' +
            '<img src="https://i.ytimg.com/vi/' + pv.id + '/hqdefault.jpg" alt="" loading="lazy">' + '<span class="video__play">' + ic('play') + '</span></button>';
        } else {
          media = '<div class="video__thumb video__thumb--ph"><span class="video__num">Video ' + (i + 1) + '</span>' + ic('play', 'video__ph-ic') +
            '<span class="video__dur">' + ic('clock') + ' ' + v.dur + '</span>' + (pv ? '' : '<span class="video__soon">Segera tayang</span>') + '</div>';
        }
        var open = pv && pv.kind !== 'youtube'
          ? '<a class="btn btn-outline btn-block" href="' + esc(pv.url) + '" target="_blank" rel="noopener">' + ic('external') + ' Tonton di ' + ({ tiktok: 'TikTok', instagram: 'Instagram', link: 'Platform' }[pv.kind]) + '</a>'
          : '';
        return '<article class="video">' + media + '<div class="video__body">' +
          '<h3>' + esc(v.title) + '</h3>' +
          '<blockquote>“' + esc(v.hook) + '”</blockquote>' +
          '<p>' + esc(v.poin) + '</p>' + open +
          '<a class="video__cta" href="' + v.link + '">' + esc(v.cta) + ' ' + ic('arrow-right') + '</a>' +
          '</div></article>';
      }).join('') + '</div>' +
      '<div class="cta-strip"><div><strong>Bagikan CekKaki.id ke keluarga & grup Prolanis</strong><p>Semakin banyak yang tahu, semakin banyak luka yang bisa dicegah.</p></div>' +
      '<button type="button" class="btn btn-primary" data-action="share-link">' + ic('share') + ' Bagikan Link</button></div>';
  }

  /* =========================================================
   *  HALAMAN: CEK FOTO KAKI (AI) + PROSES TEKNIS
   * ======================================================= */
  var photoState = { status: 'idle', progress: 0, label: '', result: null, imgUrl: '', error: '', heat: false };

  var SEV = {
    normal: {
      tone: 'rendah', icon: 'check-circle', label: 'NORMAL', sub: 'Tidak terlihat tanda ulkus',
      title: 'Tidak terlihat luka (ulkus) pada foto ini',
      text: 'Sistem tidak menemukan area yang menyerupai luka terbuka pada foto. Tetap lakukan pemeriksaan kaki setiap hari.',
      actions: [
        'Tetap periksa kaki <strong>setiap hari</strong>, termasuk sela jari dan telapak (gunakan cermin atau minta bantuan keluarga).',
        'Foto tidak bisa mendeteksi saraf mati rasa. Lakukan juga <a href="#/cek-kaki" class="link-inline">Skrining Risiko Kaki</a> (tes sentuhan 6 jari).',
        'Jika Anda merasa ada luka, lecet, kemerahan, atau bengkak yang tidak terlihat jelas di foto, tetap periksakan ke Puskesmas.'
      ]
    },
    biasa: {
      tone: 'tinggi', icon: 'alert-triangle', label: 'ULKUS — BIASA', sub: 'Kemungkinan ulkus tingkat ringan–sedang',
      title: 'Terlihat kemungkinan ulkus (luka) — periksakan dalam 1×24 jam',
      text: 'Ada area pada foto yang menyerupai luka/ulkus kaki diabetik. Ukurannya belum luas, tetapi luka kaki pada diabetes bisa memburuk dengan cepat.',
      actions: [
        '<strong>Periksakan ke Puskesmas / dokter paling lambat besok (1×24 jam).</strong> Bawa foto ini.',
        'Tutup luka dengan kasa steril yang bersih dan kering. Jangan dioles ramuan, salep sembarangan, atau bubuk kopi.',
        'Kurangi menapak / berjalan dengan kaki yang luka. Pakai alas kaki tertutup yang longgar.',
        'Segera ke IGD jika muncul nanah, bau, bengkak kemerahan meluas, atau demam.'
      ]
    },
    parah: {
      tone: 'darurat', icon: 'alert-circle', label: 'ULKUS — PARAH', sub: 'Kemungkinan ulkus tingkat berat',
      title: 'Terlihat kemungkinan ulkus yang PARAH — segera ke fasilitas kesehatan HARI INI',
      text: 'Area luka pada foto tampak luas, lebih dari satu, atau ada jaringan gelap/hitam. Ini perlu ditangani tenaga kesehatan secepatnya untuk mencegah infeksi berat dan amputasi.',
      actions: [
        '<strong>Segera ke IGD rumah sakit atau Puskesmas hari ini juga.</strong>',
        'Jangan menapak dengan kaki yang luka. Minta keluarga mengantar.',
        'Tutup luka dengan kasa steril yang bersih. Jangan merendam kaki atau mengoles apa pun.',
        'Bawa daftar obat dan hasil gula darah terakhir.'
      ]
    },
    tidak_jelas: {
      tone: 'sedang', icon: 'alert-circle', label: 'TIDAK DAPAT DINILAI', sub: 'Kaki tidak terlihat jelas di foto',
      title: 'Foto belum bisa dinilai — silakan foto ulang',
      text: 'Sistem tidak menemukan area kulit kaki yang cukup pada foto ini, sehingga tidak memberi kesimpulan agar tidak menyesatkan.',
      actions: [
        'Foto ulang di tempat terang (cahaya siang), tanpa lampu kilat yang menyilaukan.',
        'Dekatkan kamera ±30 cm sehingga kaki memenuhi sebagian besar foto.',
        'Gunakan latar polos (kain/kertas putih) dan pastikan foto tidak buram.',
        'Jika ada luka, nanah, bengkak, atau demam, jangan menunggu hasil foto — segera ke Puskesmas/IGD.'
      ]
    }
  };

  function confWord(c) {
    return c >= 0.85 ? 'tinggi' : c >= 0.65 ? 'sedang' : 'rendah';
  }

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

  function renderPhoto(r) {
    if (r && r.sub === 'proses') return renderPhotoProcess();
    var head = pageHead({
      badge: ic('camera') + ' Modul Foto • Kecerdasan Buatan',
      title: 'Cek Foto Kaki',
      sub: 'Foto atau unggah gambar kaki. Sistem menilai apakah ada tanda <strong>ulkus (luka kaki diabetik)</strong>, menunjukkan lokasinya, dan memberi nilai keyakinan. Foto <strong>tidak dikirim ke mana pun</strong> — dianalisis langsung di HP Anda.'
    });
    var s = photoState, body;
    if (s.status === 'loading') body = photoLoading();
    else if (s.status === 'done' && s.result) body = photoResult(s.result);
    else body = photoIntro();
    app.innerHTML = head + '<div class="container section narrow">' + body + '</div>';
    if (s.status === 'done' && s.result) mountPhotoCanvas();
  }

  function photoInputs() {
    return '<div class="photo-pick">' +
      '<label class="btn btn-primary btn-lg photo-pick__btn">' + ic('camera') + ' Ambil Foto dengan Kamera' +
        '<input type="file" accept="image/*" capture="environment" data-photo-input class="sr-only"></label>' +
      '<label class="btn btn-outline btn-lg photo-pick__btn">' + ic('upload') + ' Unggah dari Galeri' +
        '<input type="file" accept="image/*" data-photo-input class="sr-only"></label>' +
      '</div>';
  }

  function photoIntro() {
    var err = photoState.status === 'error'
      ? '<div class="alert alert--error" role="alert">' + ic('alert-circle') + '<span>' + esc(photoState.error) + '</span></div>' : '';
    return err +
      '<div class="card photo-intro">' +
        '<div class="photo-intro__visual" aria-hidden="true">' + ic('scan') + '</div>' +
        '<h2 class="h3">Pilih cara memasukkan foto</h2>' +
        '<p class="muted">Gunakan foto telapak atau punggung kaki yang ingin diperiksa.</p>' +
        photoInputs() +
      '</div>' +
      '<div class="card"><h2 class="h3">' + ic('sun') + ' Tips agar hasil akurat</h2><ul class="tips-grid">' +
        '<li>' + ic('sun') + '<span><strong>Terang</strong> — pakai cahaya siang atau lampu terang, tanpa bayangan.</span></li>' +
        '<li>' + ic('target') + '<span><strong>Fokus & dekat</strong> — jarak ±30 cm, kaki memenuhi sebagian besar foto.</span></li>' +
        '<li>' + ic('image') + '<span><strong>Latar polos</strong> — alas kain/kertas putih atau lantai polos.</span></li>' +
        '<li>' + ic('eye') + '<span><strong>Satu sisi kaki</strong> — foto telapak dan punggung kaki secara terpisah.</span></li>' +
      '</ul></div>' +
      '<aside class="disclaimer disclaimer--compact" role="note"><div class="disclaimer__icon">' + ic('alert-triangle') + '</div><div>' +
        '<strong class="disclaimer__title">Penting</strong>' +
        '<p>Hasil foto adalah <strong>perkiraan komputer, BUKAN diagnosis dokter</strong>. Model bisa keliru (misalnya karena cahaya, kotoran, tato, atau luka yang tidak terlihat). Jika ragu, atau ada nanah, bengkak, bau, atau demam, <strong>segera ke Puskesmas/IGD</strong>.</p>' +
      '</div></aside>' +
      '<p class="center"><a class="link-inline" href="#/foto-kaki/proses">' + ic('cpu') + ' Lihat cara kerja & hasil validasi model</a></p>';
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

  function photoResult(res) {
    var c = SEV[res.severity], conf = res.confidence, cw = confWord(conf);
    var where = res.isUlcer ? '<ul class="lesion-list">' + res.boxes.map(function (b, i) {
      return '<li><span class="lesion-num">' + (i + 1) + '</span><span>Area ' + (i + 1) + ' di ' + posWord(b) + '</span></li>';
    }).join('') + '</ul>' : '';
    var tissue = res.isUlcer ? tissueBar(res.tissue) : '';
    return '<article class="risk-card risk--' + c.tone + ' photo-verdict">' +
        '<header class="risk-card__head">' + ic(c.icon) + '<div><span class="risk-card__label">' + c.label + '</span><span class="risk-card__sub">' + c.sub + '</span></div></header>' +
        '<div class="risk-card__body"><h2>' + c.title + '</h2><p>' + c.text + '</p>' +
        (res.severity === 'tidak_jelas' ? '' : '<div class="conf"><div class="conf__head"><span>Keyakinan sistem</span><strong>' + pctConf(conf) + ' <small>(' + cw + ')</small></strong></div>' +
          '<div class="conf__bar conf--' + cw + '"><span style="width:' + Math.round(conf * 100) + '%"></span></div>' +
          '<p class="small muted">' + (cw === 'rendah'
            ? 'Keyakinan rendah: hasil meragukan. Ulangi foto dengan cahaya lebih terang & lebih dekat, atau minta tenaga kesehatan melihat langsung.'
            : cw === 'sedang' ? 'Keyakinan sedang: sebaiknya foto ulang dari sudut lain untuk memastikan.'
            : 'Sistem cukup yakin dengan hasil ini, namun tetap bukan diagnosis dokter.') + '</p></div>') +
        '</div></article>' +
      (res.quality.length ? '<div class="alert alert--warn" role="status">' + ic('info') + '<span><strong>Kualitas foto:</strong> ' + esc(res.quality.join(', ')) + '. Hasil bisa kurang akurat — sebaiknya foto ulang.</span></div>' : '') +
      '<div class="card photo-view">' +
        '<div class="photo-view__head"><h2 class="h3">' + ic('target') + (res.isUlcer ? ' Lokasi yang dicurigai' : ' Foto yang dianalisis') + '</h2>' +
        (res.isUlcer ? '<label class="switch"><input type="checkbox" data-photo-heat' + (photoState.heat ? ' checked' : '') + '><span class="switch__track" aria-hidden="true"></span><span>Peta panas</span></label>' : '') + '</div>' +
        '<div class="photo-view__canvas" id="ph-canvas"></div>' +
        (res.isUlcer ? '<p class="small muted">Kotak merah bernomor = area yang dianggap ulkus. ' + (photoState.heat ? 'Warna merah/kuning pada peta panas = makin mirip ulkus, biru = kulit normal.' : '') + '</p>' + where : '') +
      '</div>' +
      (res.isUlcer ? '<div class="card"><h2 class="h3">' + ic('activity') + ' Gambaran luka</h2>' +
        '<dl class="kv"><div><dt>Jumlah area</dt><dd>' + res.lesions + '</dd></div>' +
        '<div><dt>Perkiraan luas</dt><dd>±' + pct(res.areaFrac) + ' dari permukaan kaki di foto</dd></div>' +
        (res.reasons.length ? '<div><dt>Alasan dinilai parah</dt><dd>' + esc(res.reasons.join('; ')) + '</dd></div>' : '') +
        '</dl>' + tissue + '</div>' : '') +
      '<div class="card"><h2 class="h3">' + ic('clipboard') + ' Yang perlu Anda lakukan</h2><ol class="action-list">' +
        c.actions.map(function (a) { return '<li>' + a + '</li>'; }).join('') + '</ol>' +
        (res.severity === 'parah' ? emergencyButtons() : '') + '</div>' +
      '<aside class="disclaimer disclaimer--compact" role="note"><div class="disclaimer__icon">' + ic('alert-triangle') + '</div><div>' +
        '<strong class="disclaimer__title">Bukan diagnosis</strong>' +
        '<p>Ini perkiraan otomatis dari foto (akurasi validasi model ±' + (res.valAcc ? pct(res.valAcc) : '—') + ' pada data uji silang, bukan 100%). Keputusan pengobatan tetap oleh dokter/perawat.</p>' +
      '</div></aside>' +
      '<div class="action-grid">' +
        photoInputs().replace('photo-pick', 'photo-pick photo-pick--inline').replace('Ambil Foto dengan Kamera', 'Foto Ulang').replace('Unggah dari Galeri', 'Unggah Foto Lain') +
        '<a class="btn btn-outline btn-lg" href="#/foto-kaki/proses">' + ic('cpu') + ' Lihat Proses Analisis</a>' +
        '<a class="btn btn-outline btn-lg" href="#/hasil">' + ic('share') + ' Ringkasan & Bagikan</a>' +
      '</div>';
  }

  function tissueBar(t) {
    var parts = [['merah', 'Merah (jaringan granulasi)', '#dc2626'], ['kuning', 'Kuning (jaringan mati lunak / slough)', '#eab308'], ['hitam', 'Hitam (jaringan mati / nekrosis)', '#1f2937']];
    return '<h3 class="h4">Komposisi jaringan luka (dari warna)</h3><div class="tissue-bar" role="img" aria-label="Komposisi warna luka">' +
      parts.map(function (p) { var v = t[p[0]] || 0; return v > 0.005 ? '<span style="width:' + (v * 100).toFixed(1) + '%;background:' + p[2] + '" title="' + p[1] + ': ' + pct(v) + '"></span>' : ''; }).join('') +
      '</div><ul class="tissue-legend">' + parts.map(function (p) {
        return '<li><i style="background:' + p[2] + '"></i>' + p[1] + ' <strong>' + pct(t[p[0]] || 0) + '</strong></li>';
      }).join('') + '</ul><p class="small muted">Perkiraan dari warna piksel; jaringan hitam/kuning biasanya menandakan luka yang lebih berat.</p>';
  }

  function mountPhotoCanvas() {
    var res = photoState.result, box = document.getElementById('ph-canvas');
    if (!res || !box) return;
    var cv = photoState.heat && res.isUlcer ? res.stages.heat : res.stages.final;
    cv.className = 'photo-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', res.isUlcer ? 'Foto kaki dengan ' + res.lesions + ' area dicurigai ulkus ditandai kotak merah' : 'Foto kaki yang dianalisis, tidak ada area ulkus');
    box.innerHTML = '';
    box.appendChild(cv);
  }

  function handlePhotoFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(file.name || '')) {
      photoState = { status: 'error', error: 'File yang dipilih bukan gambar. Pilih foto (JPG/PNG).', progress: 0, heat: false };
      return renderPhoto();
    }
    if (file.size > 30 * 1024 * 1024) {
      photoState = { status: 'error', error: 'Ukuran foto terlalu besar (maks. 30 MB).', progress: 0, heat: false };
      return renderPhoto();
    }
    if (photoState.imgUrl) { try { URL.revokeObjectURL(photoState.imgUrl); } catch (e) { /* */ } }
    var url = URL.createObjectURL(file);
    photoState = { status: 'loading', progress: 2, label: 'Membuka foto', result: null, imgUrl: url, error: '', heat: false };
    if (parseRoute().path !== 'foto-kaki' || parseRoute().sub) go('#/foto-kaki'); else renderPhoto();
    window.scrollTo(0, 0);
    var img = new Image();
    img.onload = function () { runAnalysis(img); };
    img.onerror = function () {
      photoState = { status: 'error', error: 'Foto tidak bisa dibuka. Coba format JPG/PNG atau ambil ulang foto.', progress: 0, heat: false };
      renderPhoto();
    };
    img.src = url;
  }

  function runAnalysis(img) {
    if (!window.CekUlkus) {
      photoState.status = 'error'; photoState.error = 'Modul analisis tidak termuat. Muat ulang halaman.';
      return renderPhoto();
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
        if (m && m.cv && m.cv[m.best]) res.valAcc = m.cv[m.best].oof.accuracy;
        res.date = new Date().toISOString();
        photoState.status = 'done'; photoState.result = res;
        store.set(K.photo, { date: res.date, severity: res.severity, isUlcer: res.isUlcer, confidence: res.confidence, areaFrac: res.areaFrac, lesions: res.lesions, quality: res.quality });
        addHistory('foto', { category: res.severity, date: res.date });
        track('photo_analysis', { severity: res.severity });
        if (parseRoute().path === 'foto-kaki') { renderPhoto(parseRoute()); window.scrollTo(0, 0); }
      });
    }).catch(function (e) {
      console.error(e);
      photoState.status = 'error';
      photoState.error = 'Analisis gagal: ' + (e && e.message ? e.message : 'kesalahan tidak dikenal') + '. Coba foto lain atau muat ulang halaman.';
      if (parseRoute().path === 'foto-kaki') renderPhoto();
    });
  }

  /* ---------- Halaman teknis: proses & validasi ---------- */
  function renderPhotoProcess() {
    var head = pageHead({ badge: ic('cpu') + ' Untuk Tenaga Kesehatan & Peneliti', title: 'Proses Analisis Foto & Validasi Model',
      sub: 'Alur lengkap dari foto mentah hingga keputusan ulkus/normal, beserta hasil training dan validasi model pada dataset DFU.' });
    app.innerHTML = head + '<div class="container section">' +
      '<p><a class="link-inline" href="#/foto-kaki">' + ic('arrow-left') + ' Kembali ke Cek Foto Kaki</a></p>' +
      '<div id="proc-body"><div class="card"><p class="muted">Memuat data model…</p></div></div></div>';
    loadScript('assets/model/metrics.js', 'CEKKAKI_METRICS').then(function (m) {
      var el = document.getElementById('proc-body');
      if (el) { el.innerHTML = processHtml(m); mountProcessCanvases(); }
    }, function () {
      var el = document.getElementById('proc-body');
      if (el) el.innerHTML = '<div class="alert alert--error">' + ic('alert-circle') + '<span>Data metrik model belum tersedia. Jalankan training terlebih dahulu (lihat README).</span></div>';
    });
  }

  function stageFig(key, cap) {
    return '<figure class="stage-fig"><div class="stage-fig__img" data-stage="' + key + '"></div><figcaption>' + cap + '</figcaption></figure>';
  }

  function processHtml(M) {
    var res = photoState.status === 'done' ? photoState.result : null;
    var best = M.cv[M.best], other = M.cv[M.best === 'pretrained' ? 'scratch' : 'pretrained'] || null;
    var ds = M.dataset, p = ds.patch;
    var n = function (v) { return Number(v).toLocaleString('id-ID'); };

    var steps = [
      { t: 'Input foto', i: 'camera', d: 'Foto dari kamera/galeri dibaca di browser, orientasi EXIF dikoreksi, dan diperkecil ke maks. 1600 px. Foto tidak pernah diunggah ke server.',
        live: res ? stageFig('original', 'Foto asli (' + res.size.w + '×' + res.size.h + ' px)') : '' },
      { t: 'Pra-pemrosesan & cek kualitas', i: 'sun', d: 'Diukur kecerahan rata-rata dan ketajaman (varians operator Laplacian). Foto gelap (<55), terlalu terang (>225), atau buram (<25) diberi peringatan.',
        live: res ? '<dl class="kv kv--compact"><div><dt>Kecerahan</dt><dd>' + res.brightness.toFixed(0) + ' / 255</dd></div><div><dt>Ketajaman (var. Laplacian)</dt><dd>' + res.sharpness.toFixed(0) + '</dd></div><div><dt>Peringatan</dt><dd>' + (res.quality.length ? esc(res.quality.join(', ')) : 'tidak ada') + '</dd></div></dl>' : '' },
      { t: 'Segmentasi kaki (ROI)', i: 'scan', d: 'Piksel kulit dideteksi dengan aturan ruang warna YCbCr (Cr 133–185, Cb 72–135), dibersihkan dengan operasi morfologi <em>closing</em>, lalu komponen terhubung terbesar dijadikan area kaki (Region of Interest). Latar belakang dibuang agar tidak dianggap luka.',
        live: res ? stageFig('mask', 'Masker kulit (berwarna) & kotak ROI (biru). Area kulit: ' + pct(res.skinFrac) + ' foto') : '' },
      { t: 'Normalisasi skala & intensitas', i: 'ruler', d: 'ROI di-resize sehingga sisi terpanjang 896 px — setara skala patch 224×224 pada dataset training — lalu nilai piksel dinormalisasi ke rentang [−1, 1] (x/127,5 − 1).',
        live: res ? stageFig('roi', 'ROI ternormalisasi ' + res.size.nw + '×' + res.size.nh + ' px') : '' },
      { t: 'Ekstraksi fitur (CNN hibrida)', i: 'layers', d: 'CNN ringan (' + n(M.params) + ' parameter): stem konvolusi 3×3 → 4 blok hibrida, masing-masing berisi 4 cabang paralel (1×1, 3×3, 5×5, 3×3 dilasi-2) yang digabung, difusi konvolusi 1×1, lalu dijumlahkan dengan jalur <em>residual</em> — mengikuti ide Alzubaidi dkk. (2022) dan DFU_QUTNet (2020). Hasilnya peta fitur 256 kanal dengan stride 32 px.',
        live: res ? stageFig('features', 'Rata-rata aktivasi peta fitur (' + res.grid.w + '×' + res.grid.h + ' sel)') : '' },
      { t: 'Klasifikasi patch (sliding window)', i: 'scan', d: 'Setiap jendela 7×7 sel (= patch 224×224 px) digeser per 32 px. Untuk tiap jendela: Global Average Pooling → lapisan dense → softmax ber-<em>temperature scaling</em> (T = ' + Number(best.temperature).toFixed(2).replace('.', ',') + ') = probabilitas ulkus. Komputasi dilakukan sekali untuk seluruh foto (fully-convolutional), bukan berulang per patch.',
        live: res ? stageFig('windows', res.grid.windows + ' jendela dinilai, ' + res.windowsPositive + ' positif (merah)') : '' },
      { t: 'Lokalisasi (Class Activation Map)', i: 'target', d: 'Bobot dense dikalikan langsung ke tiap sel peta fitur (CAM, Zhou dkk. 2016) sehingga terlihat bagian foto mana yang paling “mirip ulkus”. Sel panas (≥0,5) di dalam jendela positif membentuk area lesi; komponen terhubungnya menjadi kotak bernomor.',
        live: res ? stageFig('heat', 'Peta panas CAM: merah = mirip ulkus, biru = kulit normal') : '' },
      { t: 'Fitur jaringan (warna RYB)', i: 'droplet', d: 'Di dalam area lesi, piksel dikelompokkan dengan model warna luka Red–Yellow–Black (HSV): merah = granulasi, kuning = slough/fibrin, hitam = nekrosis.',
        live: res && res.isUlcer ? '<p>Merah ' + pct(res.tissue.merah) + ' • Kuning ' + pct(res.tissue.kuning) + ' • Hitam ' + pct(res.tissue.hitam) + ' (dari piksel berwarna luka di dalam area CNN)</p>' : (res ? '<p class="muted">Tidak dihitung (tidak ada lesi).</p>' : '') },
      { t: 'Keputusan & tingkat keparahan', i: 'check-circle', d: '<strong>Ulkus</strong> jika probabilitas jendela tertinggi ≥ 0,5. Luas lesi dihitung dari piksel berwarna luka (merah/kuning/hitam) di dalam sel yang ditandai CNN (ambang sel 0,7), dibagi luas kaki. <strong>Parah</strong> jika luas lesi ≥ 10% permukaan kaki, ATAU jaringan hitam ≥ 25% lesi (dengan luas ≥ 1%), ATAU ≥ 2 lesi dengan luas total ≥ 5%. Selain itu <strong>Biasa</strong>. Nilai keyakinan = probabilitas terkalibrasi kelas yang dipilih.',
        live: res ? '<p><strong>' + SEV[res.severity].label + '</strong> — probabilitas ulkus maks. ' + pct(res.prob, 1) + ', keyakinan ' + pct(res.confidence, 1) + ', luas lesi ' + pct(res.areaFrac, 1) + ', waktu komputasi ' + (res.ms / 1000).toFixed(1).replace('.', ',') + ' detik.' + (res.reasons.length ? ' Alasan parah: ' + esc(res.reasons.join('; ')) + '.' : '') + '</p>' + stageFig('final', 'Keluaran akhir yang ditampilkan ke pengguna') : '' }
    ];

    var pipe = '<section class="section-block"><h2 class="section-title">' + ic('activity') + ' A. Alur Analisis (Pipeline)</h2>' +
      (res ? '<p class="muted section-sub">Ditampilkan dengan foto terakhir yang Anda analisis.</p>'
           : '<div class="alert alert--info">' + ic('info') + '<span>Analisis satu foto di <a class="link-inline" href="#/foto-kaki">Cek Foto Kaki</a> untuk melihat setiap tahap diterapkan pada foto Anda.</span></div>') +
      '<ol class="pipeline">' + steps.map(function (s, i) {
        return '<li class="pipeline__step"><div class="pipeline__num">' + (i + 1) + '</div><div class="pipeline__body"><h3 class="h4">' + ic(s.i) + ' ' + s.t + '</h3><p>' + s.d + '</p>' + (s.live ? '<div class="pipeline__live">' + s.live + '</div>' : '') + '</div></li>';
      }).join('') + '</ol></section>';

    var ab = M.ablation_prev;   // perbandingan pra-latih vs dari nol (run sebelumnya, protokol patch saja)
    var pj = best.per_jenis;
    var data = '<section class="section-block"><h2 class="section-title">' + ic('image') + ' B. Dataset & Training</h2><div class="two-col">' +
      '<div class="card"><h3 class="h4">Data yang dipakai</h3><table class="tbl"><tbody>' +
        '<tr><th>Patch 224×224 (total file)</th><td>' + n(p.total) + '</td></tr>' +
        '<tr><th>Dikeluarkan: mirip/identik dengan TestSet</th><td>' + n(p.bocor_testset) + '</td></tr>' +
        '<tr><th>Dikeluarkan: duplikat identik (file “- Copy”)</th><td>' + n(p.duplikat) + '</td></tr>' +
        '<tr><th>Patch unik</th><td>' + n(p.patch_unik != null ? p.patch_unik : p.dipakai) + (p.normal_patch != null ? ' (' + n(p.normal_patch) + ' normal, ' + n(p.ulkus_patch) + ' ulkus)' : '') + '</td></tr>' +
        (p.patch_dipetakan != null ? '<tr><th>Patch yang asal fotonya ditemukan (SIFT + RANSAC)</th><td>' + n(p.patch_dipetakan) + ' patch dari ' + n(p.foto_asal) + ' foto asli</td></tr>' : '') +
        (p.negatif_foto_asli ? '<tr><th>Tambahan negatif dari foto asli (latar, tepi kaki, jari, kulit sehat)</th><td>' + n(p.negatif_foto_asli) + '</td></tr>' : '') +
        (p.positif_konteks ? '<tr><th>Tambahan positif berkonteks (kotak ulkus 1,5×)</th><td>' + n(p.positif_konteks) + '</td></tr>' : '') +
        '<tr><th>Total sampel training</th><td><strong>' + n(p.dipakai) + '</strong> (' + n(p.normal) + ' bukan ulkus, ' + n(p.ulkus) + ' ulkus)</td></tr>' +
        '<tr><th>Kelompok untuk validasi</th><td>' + n(p.grup_unik) + ' grup (foto asal sama / near-duplicate)</td></tr>' +
        '<tr><th>Gambar domain-sama untuk pra-latih</th><td>' + n(ds.pretrain.dipakai) + ' (dari ' + n(ds.pretrain.total) + '; ' + n(ds.pretrain.bocor_testset) + ' dibuang karena ada di TestSet, ' + n(ds.pretrain.duplikat) + ' duplikat)</td></tr>' +
        '<tr><th>TestSet terpisah</th><td>Tidak dipakai sama sekali untuk training/pemilihan model</td></tr>' +
      '</tbody></table></div>' +
      '<div class="card"><h3 class="h4">Strategi training</h3><ol class="plain-list">' +
        '<li><strong>Pra-latih satu domain</strong> (Alzubaidi 2020): CNN dilatih menebak rotasi (0/90/180/270°) ' + n(ds.pretrain_crops) + ' potongan gambar luka/kaki tanpa label, ' + M.epochs_pretrain + ' epoch — akurasi rotasi akhir ' + pct(M.pretrain.final_rotation_accuracy) + '.</li>' +
        '<li><strong>Pemetaan patch → foto asli</strong>: fitur SIFT + RANSAC menemukan lokasi tiap patch ulkus di foto aslinya. Dari situ diambil contoh <em>bukan ulkus</em> yang realistis (latar, seprai, tepi kaki, jari) agar model tidak menganggap semua yang bukan kulit polos sebagai luka.</li>' +
        '<li><strong>Fine-tune</strong> ke kelas ulkus vs bukan ulkus, ' + M.epochs_finetune + ' epoch, AdamW + cosine decay, bobot kelas seimbang, batch ' + M.batch + '.</li>' +
        '<li><strong>Augmentasi</strong> (DFU_QUTNet): rotasi 90°, flip horizontal/vertikal, zoom 75–100%, kecerahan, kontras, saturasi, hue.</li>' +
        '<li><strong>Validasi silang ' + M.folds + '-fold dikelompokkan per foto asli</strong>: semua sampel dari foto yang sama selalu berada di sisi yang sama (train atau validasi) — mencegah kebocoran data.</li>' +
        '<li><strong>Kalibrasi</strong> nilai keyakinan dengan temperature scaling pada prediksi out-of-fold.</li>' +
        '<li>Model final dilatih pada semua sampel dengan strategi <strong>' + (M.best === 'pretrained' ? 'pra-latih satu domain' : 'dari nol') + '</strong>.</li>' +
      '</ol></div></div></section>';

    var o = best.oof, cm = '<table class="cm"><caption>Matriks konfusi (prediksi out-of-fold, ' + n(o.tp + o.tn + o.fp + o.fn) + ' sampel)</caption>' +
      '<thead><tr><th></th><th scope="col">Prediksi: Bukan ulkus</th><th scope="col">Prediksi: Ulkus</th></tr></thead><tbody>' +
      '<tr><th scope="row">Sebenarnya: Bukan ulkus</th><td class="cm--ok">' + o.tn + '</td><td class="cm--bad">' + o.fp + '</td></tr>' +
      '<tr><th scope="row">Sebenarnya: Ulkus</th><td class="cm--bad">' + o.fn + '</td><td class="cm--ok">' + o.tp + '</td></tr></tbody></table>' +
      (pj ? '<table class="tbl"><thead><tr><th>Jenis sampel</th><th>Benar</th></tr></thead><tbody>' +
        [['patch', 'Patch asli dataset'], ['neg', 'Negatif dari foto asli (latar/tepi/jari)'], ['ctx', 'Ulkus berkonteks (1,5×)']].map(function (k) {
          var v = pj[k[0]]; return v && v.n ? '<tr><td>' + k[1] + '</td><td>' + n(v.benar) + ' / ' + n(v.n) + ' (' + pct(v.benar / v.n, 1) + ')</td></tr>' : '';
        }).join('') + '</tbody></table>' : '');

    var keys = [['accuracy', 'Akurasi'], ['precision', 'Presisi'], ['recall', 'Recall (sensitivitas)'], ['specificity', 'Spesifisitas'], ['f1', 'F1-score']];
    var mt = '<table class="tbl tbl--metrics"><thead><tr><th>Metrik</th><th>Nilai (rata-rata ± SD ' + M.folds + ' fold)</th></tr></thead><tbody>' +
      keys.map(function (k) {
        return '<tr><th>' + k[1] + '</th><td><strong>' + pct(best.mean[k[0]], 1) + '</strong> ± ' + pct(best.std[k[0]], 1) + '</td></tr>';
      }).join('') +
      '<tr><th>AUC-ROC (out-of-fold)</th><td><strong>' + best.auc.toFixed(3).replace('.', ',') + '</strong></td></tr>' +
      '<tr><th>ECE kalibrasi (sebelum → sesudah)</th><td>' + pct(best.ece_raw, 1) + ' → <strong>' + pct(best.ece, 1) + '</strong></td></tr>' +
      '</tbody></table>';

    var abl = '';
    if (other || (ab && ab.cv && ab.cv.scratch)) {
      var A = other ? { pretrained: M.cv.pretrained, scratch: M.cv.scratch } : ab.cv;
      abl = '<div class="card"><h3 class="h4">Ablasi: pra-latih satu domain vs dari nol</h3>' +
        '<table class="tbl"><thead><tr><th>Metrik</th><th>Pra-latih satu domain</th><th>Dari nol</th></tr></thead><tbody>' +
        [['f1', 'F1-score'], ['recall', 'Recall'], ['precision', 'Presisi'], ['specificity', 'Spesifisitas']].map(function (k) {
          return '<tr><th>' + k[1] + '</th><td>' + pct(A.pretrained.mean[k[0]], 1) + '</td><td>' + pct(A.scratch.mean[k[0]], 1) + '</td></tr>';
        }).join('') +
        '<tr><th>Ulkus terlewat (FN)</th><td>' + A.pretrained.oof.fn + '</td><td>' + A.scratch.oof.fn + '</td></tr>' +
        '</tbody></table><p class="small muted">' + (other ? 'Protokol sama dengan model ini.' : 'Dari run training sebelumnya (' + esc(ab.protokol) + '); pra-latih menghasilkan lebih sedikit ulkus terlewat, sehingga dipakai untuk model final.') + '</p></div>';
    }

    var val = '<section class="section-block"><h2 class="section-title">' + ic('check-circle') + ' C. Hasil Validasi</h2>' +
      '<div class="stat-row">' +
        statTile('F1-score', pct(best.mean.f1, 1)) + statTile('Recall (luka tertangkap)', pct(best.mean.recall, 1)) +
        statTile('Spesifisitas (bukan luka benar)', pct(best.mean.specificity, 1)) + statTile('AUC-ROC', best.auc.toFixed(3).replace('.', ',')) +
      '</div>' +
      '<div class="two-col"><div class="card">' + mt + '</div><div class="card">' + cm + '</div></div>' +
      '<div class="two-col">' +
        '<div class="card"><h3 class="h4">Kurva ROC (out-of-fold)</h3>' + rocSvg(best.roc, best.auc) + '</div>' +
        '<div class="card"><h3 class="h4">Kurva belajar (rata-rata ' + M.folds + ' fold)</h3>' + curveSvg(best.curve_train_acc, best.curve_val_acc) + '</div>' +
      '</div>' + abl +
      '<div class="card"><h3 class="h4">Pembanding dari paper rujukan</h3><table class="tbl"><thead><tr><th>Studi</th><th>Metode</th><th>F1</th></tr></thead><tbody>' +
        '<tr><td>Alzubaidi dkk. 2020 — DFU_QUTNet</td><td>CNN paralel + SVM, patch 224</td><td>94,5%</td></tr>' +
        '<tr><td>Alzubaidi dkk. 2020 — Transfer learning medis</td><td>Pra-latih satu domain</td><td>97,6%</td></tr>' +
        '<tr><td>Alzubaidi dkk. 2022 — Hybrid DCNN</td><td>Konvolusi paralel + residual + GAP</td><td>94,8% / 97,3%</td></tr>' +
        '<tr><td><strong>CekKaki.id (model ini)</strong></td><td>Hybrid CNN ringan + pra-latih self-supervised + negatif dari foto asli, validasi ' + M.folds + '-fold per foto asli</td><td><strong>' + pct(best.mean.f1, 1) + '</strong></td></tr>' +
      '</tbody></table><p class="small muted">Angka tidak bisa dibandingkan langsung: protokol pembagian data, jumlah data, dan jenis sampel berbeda. Model ini juga sengaja dibuat kecil agar berjalan di HP tanpa internet.</p></div>' +
      '</section>';

    var lim = '<section class="section-block"><h2 class="section-title">' + ic('alert-triangle') + ' D. Keterbatasan</h2><div class="card"><ul class="plain-list">' +
      '<li>Dataset tidak memiliki label tingkat keparahan (mis. Wagner/Texas). Kategori <em>Biasa/Parah</em> adalah aturan berbasis luas lesi & warna jaringan, <strong>belum divalidasi klinis</strong>.</li>' +
      '<li>Negatif dari foto asli diambil di luar kotak ulkus yang diketahui; jika ada luka lain yang tidak dibuat patch-nya, sebagian kecil label negatif bisa keliru.</li>' +
      '<li>Hampir semua foto asli berisi ulkus; foto kaki diabetik yang sepenuhnya sehat jarang. Evaluasi akhir sebaiknya memakai TestSet terpisah dan foto klinis lokal.</li>' +
      '<li>Model hanya mengenal 2 kelas (ulkus vs bukan ulkus). Kalus, lepuh, kuku, tato, kotoran, atau warna kulit yang sangat gelap bisa memengaruhi hasil.</li>' +
      '<li>Foto tidak dapat menilai neuropati, sirkulasi darah, atau infeksi dalam. Skrining kuesioner + tes sentuhan tetap diperlukan.</li>' +
      '<li>Bukan alat kesehatan bersertifikat; hanya untuk edukasi & skrining awal.</li>' +
      '</ul><p class="small muted">Model dilatih ' + esc(M.generated) + ' • seed ' + M.seed + ' • durasi ' + String(M.duration_min).replace('.', ',') + ' menit (CPU).</p></div></section>';

    return pipe + data + val + lim;
  }

  function statTile(label, value) {
    return '<div class="stat-tile"><strong>' + value + '</strong><span>' + label + '</span></div>';
  }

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
   *  HALAMAN: DARURAT & RUJUKAN
   * ======================================================= */
  function renderEmergency() {
    app.innerHTML = pageHead({ tone: 'danger', badge: ic('phone') + ' Modul 4', title: 'Darurat & Rujukan Puskesmas', sub: 'Jika ada luka terbuka, nanah, bengkak kemerahan, atau demam — segera periksakan diri hari ini juga.' }) +
      '<div class="container section narrow">' +
      '<div class="card sos-card"><h2 class="h3">' + ic('alert-triangle') + ' Tombol Aksi Darurat</h2>' + emergencyButtons() +
        '<p class="small muted">Tombol WhatsApp otomatis mengisi pesan berisi tanggal, kategori risiko kaki, hasil tes sentuhan, temuan visual, dan status risiko ginjal.</p></div>' +
      '<div class="two-col">' +
        '<div class="card list-card list-card--good"><h2 class="h3">' + ic('check-circle') + ' Lakukan Sambil Menuju Faskes</h2><ul>' +
          '<li>' + ic('check') + '<span>Tutup luka ringan dengan kasa steril yang bersih.</span></li>' +
          '<li>' + ic('check') + '<span>Istirahatkan kaki — jangan menapak pada kaki yang luka.</span></li>' +
          '<li>' + ic('check') + '<span>Bawa ringkasan hasil skrining & daftar obat yang diminum.</span></li></ul></div>' +
        '<div class="card list-card list-card--bad"><h2 class="h3">' + ic('ban') + ' Jangan Lakukan</h2><ul>' +
          '<li>' + ic('x') + '<span>Mengoleskan salep sembarangan, minyak panas, bubuk kopi, atau ramuan.</span></li>' +
          '<li>' + ic('x') + '<span>Merendam kaki di air hangat.</span></li>' +
          '<li>' + ic('x') + '<span>Memecahkan lepuh atau memotong kulit sendiri.</span></li></ul></div>' +
      '</div>' +
      '<h2 class="section-title">' + ic('camera') + ' Panduan 5 Langkah Foto Kaki untuk Dokter</h2>' +
      '<p class="muted section-sub">Foto yang jelas membantu dokter/perawat menilai kondisi kaki saat kontrol. Foto yang sama juga bisa dianalisis di <a class="link-inline" href="#/foto-kaki">Cek Foto Kaki</a> sebagai perkiraan awal — tetap tunjukkan kepada tenaga kesehatan.</p>' +
      '<ol class="photo-steps">' + D.photoSteps.map(function (s, i) {
        return '<li><span class="photo-steps__icon">' + ic(s.icon) + '</span><div><strong>' + (i + 1) + '. ' + s.title + '</strong><p>' + s.text + '</p></div></li>';
      }).join('') + '</ol>' +
      '</div>';
  }

  /* =========================================================
   *  HALAMAN: RINGKASAN & SURVEI
   * ======================================================= */
  function buildSummaryText() {
    var f = store.get(K.foot, null), k = store.get(K.kidney, null);
    var L = ['*Ringkasan Skrining CekKaki.id*', 'Dibuat: ' + fmtDate(new Date().toISOString())];
    if (f) {
      var fc = D.footResults[f.category];
      L.push('', '*RISIKO KAKI: ' + fc.label + '* (' + fc.sub + ')', 'Tanggal: ' + fmtDate(f.date),
        '- Tes sentuhan (IpTT): ' + ipttText(f), '- Temuan visual: ' + visualText(f));
      if (f.answers && f.answers.riwayatLuka === 'ya') L.push('- Riwayat luka kaki: Ya');
      if (f.answers && f.answers.amputasi === 'ya') L.push('- Riwayat amputasi: Ya');
      L.push('- Rekomendasi: ' + fc.title);
    } else {
      L.push('', '*RISIKO KAKI:* belum diperiksa');
    }
    if (k) {
      var kc = D.kidneyResults[k.category];
      L.push('', '*RISIKO GINJAL: ' + kc.label + '*', 'Tanggal: ' + fmtDate(k.date));
      L.push('- Faktor risiko: ' + (k.factors.length ? k.factors.join('; ') : 'tidak ditemukan'));
      if (k.category === 'tinggi') L.push('- Saran: minta cek lab eGFR & UACR saat kontrol');
    } else {
      L.push('', '*RISIKO GINJAL:* belum diperiksa');
    }
    var ph = store.get(K.photo, null);
    if (ph && SEV[ph.severity]) {
      L.push('', '*CEK FOTO KAKI (AI): ' + SEV[ph.severity].label + '*', 'Tanggal: ' + fmtDate(ph.date),
        ph.severity === 'tidak_jelas' ? '- Foto perlu diulang (kaki tidak terlihat jelas)' : '- Keyakinan sistem: ' + pctConf(ph.confidence));
      if (ph.isUlcer) L.push('- Area dicurigai: ' + ph.lesions + ' area, luas ±' + pct(ph.areaFrac) + ' permukaan kaki di foto');
    }
    L.push('', 'Catatan: ini skrining awal mandiri, BUKAN diagnosis medis. Mohon tunjukkan ringkasan ini saat kontrol ke Puskesmas/dokter.');
    var url = getSiteUrl();
    if (url) L.push('Cek mandiri gratis: ' + url);
    return L.join('\n');
  }

  function shareWA() {
    var text = buildSummaryText();
    track('share_whatsapp');
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }

  function shareLink() {
    var url = getSiteUrl() || location.href.split('#')[0];
    var data = { title: 'CekKaki.id', text: 'Cek risiko kaki & ginjal diabetik dalam 3 menit — gratis, tanpa login.', url: url };
    track('share_link');
    if (navigator.share) {
      navigator.share(data).catch(function () { /* dibatalkan pengguna */ });
      return;
    }
    copyText(data.text + ' ' + url).then(function (ok) {
      toast(ok ? 'Link berhasil disalin. Tempel di WhatsApp atau media sosial.' : 'Salin link ini: ' + url);
    });
  }

  var surveyDraft = { mudah: '', paham: '', saran: '' };
  var surveyJustSent = false;

  function renderResult() {
    var f = store.get(K.foot, null), k = store.get(K.kidney, null), ph = store.get(K.photo, null);
    if (ph && !SEV[ph.severity]) ph = null;
    var hist = store.get(K.history, []);
    if (!Array.isArray(hist)) hist = [];

    var head = pageHead({ badge: ic('clipboard') + ' Final Output & Aksi', title: 'Ringkasan & Rekomendasi', sub: 'Unduh atau screenshot ringkasan ini, lalu bawa saat kontrol ke dokter/Puskesmas.' });

    if (!f && !k && !ph) {
      app.innerHTML = head + '<div class="container section narrow"><div class="card empty">' + ic('clipboard', 'empty__ic') +
        '<h2 class="h3">Belum ada hasil skrining</h2><p class="muted">Lakukan skrining kaki atau cek risiko ginjal terlebih dahulu. Hasil hanya tersimpan di perangkat ini.</p>' +
        '<div class="action-grid"><button type="button" class="btn btn-primary btn-lg" data-action="start-foot">' + ic('foot') + ' Mulai Skrining Kaki</button>' +
        '<a class="btn btn-outline btn-lg" href="#/cek-ginjal">' + ic('kidney') + ' Cek Risiko Ginjal</a></div></div></div>';
      return;
    }

    var footBlock = f ? (function () {
      var c = D.footResults[f.category];
      return '<section class="sum-block risk--' + f.category + '"><div class="sum-block__head">' + ic('foot') + '<div><span>Risiko Kaki</span><strong>' + c.label + '</strong><small>' + c.sub + ' • ' + fmtDate(f.date) + '</small></div></div>' +
        '<dl class="kv"><div><dt>Tes sentuhan (IpTT)</dt><dd>' + esc(ipttText(f)) + '</dd></div><div><dt>Temuan visual</dt><dd>' + esc(visualText(f)) + '</dd></div>' +
        '<div><dt>Rekomendasi</dt><dd>' + c.title + '<ol class="action-list action-list--sm">' + c.actions.map(function (a) { return '<li>' + a + '</li>'; }).join('') + '</ol></dd></div></dl></section>';
    })() : '<section class="sum-block sum-block--empty">' + ic('foot') + '<span>Risiko kaki belum diperiksa. <button type="button" class="link-btn no-print" data-action="start-foot">Mulai skrining</button></span></section>';

    var kidBlock = k ? (function () {
      var c = D.kidneyResults[k.category];
      return '<section class="sum-block risk--' + k.category + '"><div class="sum-block__head">' + ic('kidney') + '<div><span>Risiko Ginjal (DKD)</span><strong>' + c.label + '</strong><small>' + fmtDate(k.date) + '</small></div></div>' +
        '<dl class="kv"><div><dt>Faktor risiko</dt><dd>' + esc(k.factors.length ? k.factors.join('; ') : 'Tidak ditemukan') + '</dd></div>' +
        '<div><dt>Rekomendasi</dt><dd>' + c.text + '</dd></div></dl></section>';
    })() : '<section class="sum-block sum-block--empty">' + ic('kidney') + '<span>Risiko ginjal belum diperiksa. <a class="link-btn no-print" href="#/cek-ginjal">Cek sekarang</a></span></section>';

    app.innerHTML = head + '<div class="container section narrow">' +
      '<div class="summary-card" id="print-area">' +
        '<div class="summary-card__top"><img src="assets/img/logo.svg" alt="" width="40" height="40"><div><strong>CekKaki<span>.id</span></strong><small>Ringkasan Skrining Mandiri</small></div>' +
        '<span class="summary-card__date">' + fmtDate(new Date().toISOString()) + '</span></div>' +
        footBlock + kidBlock +
        (ph ? '<section class="sum-block risk--' + SEV[ph.severity].tone + '"><div class="sum-block__head">' + ic('camera') + '<div><span>Cek Foto Kaki (AI)</span><strong>' + SEV[ph.severity].label + '</strong><small>' + SEV[ph.severity].sub + ' • ' + fmtDate(ph.date) + '</small></div></div>' +
          '<dl class="kv">' + (ph.severity === 'tidak_jelas' ? '' : '<div><dt>Keyakinan sistem</dt><dd>' + pctConf(ph.confidence) + '</dd></div>') +
          (ph.isUlcer ? '<div><dt>Area dicurigai</dt><dd>' + ph.lesions + ' area, ±' + pct(ph.areaFrac) + ' permukaan kaki di foto</dd></div>' : '') +
          '<div><dt>Rekomendasi</dt><dd>' + SEV[ph.severity].title + '</dd></div></dl></section>' : '') +
        '<p class="summary-card__note">' + ic('info') + '<span>Hasil ini adalah skrining awal mandiri, <strong>BUKAN diagnosis medis</strong>. Tunjukkan kepada dokter/perawat saat kontrol. Jika ada luka terbuka, nanah, bengkak, atau demam: segera ke Puskesmas/IGD.</span></p>' +
      '</div>' +

      '<div class="action-grid no-print">' +
        '<button type="button" class="btn btn-primary btn-lg" data-action="print">' + ic('download') + ' Unduh PDF / Cetak</button>' +
        '<button type="button" class="btn btn-wa btn-lg" data-action="share-wa">' + ic('chat') + ' Kirim ke WhatsApp</button>' +
        '<button type="button" class="btn btn-outline btn-lg" data-action="share-link">' + ic('share') + ' Bagikan Link Web</button>' +
        '<a class="btn btn-outline btn-lg" href="#/edukasi/video">' + ic('play') + ' Bagikan Video Edukasi</a>' +
      '</div>' +
      '<div class="tip no-print">' + ic('stethoscope') + '<span><strong>Bawa hasil ke dokter/Puskesmas saat kontrol.</strong> Tip: ambil screenshot layar ini atau pilih "Simpan sebagai PDF" di jendela cetak.</span></div>' +

      surveyHtml() +

      (hist.length ? '<div class="card no-print"><h2 class="h3">' + ic('clock') + ' Riwayat Skrining di Perangkat Ini</h2><ul class="history">' +
        hist.slice(0, 10).map(function (h) {
          if (h.type === 'foto') {
            var sv = SEV[h.category];
            return '<li><span class="history__type">' + ic('camera') + 'Foto</span>' +
              '<span class="chip risk--' + (sv ? sv.tone : 'sedang') + '">' + (sv ? sv.label : esc(h.category)) + '</span><span class="history__date">' + fmtDate(h.date) + '</span></li>';
          }
          var lbl = h.type === 'kaki' ? D.footResults[h.category] : D.kidneyResults[h.category];
          return '<li><span class="history__type">' + ic(h.type === 'kaki' ? 'foot' : 'kidney') + (h.type === 'kaki' ? 'Kaki' : 'Ginjal') + '</span>' +
            '<span class="chip risk--' + h.category + '">' + (lbl ? lbl.label : h.category) + '</span><span class="history__date">' + fmtDate(h.date) + '</span></li>';
        }).join('') + '</ul>' +
        '<button type="button" class="btn btn-ghost" data-action="clear-data">' + ic('trash') + ' Hapus Semua Data di Perangkat Ini</button></div>' : '') +
      '</div>';
  }

  function surveyHtml() {
    if (surveyJustSent) {
      return '<div class="card survey survey--done no-print">' + ic('heart', 'empty__ic') + '<h2 class="h3">Terima kasih atas masukan Anda!</h2>' +
        '<p class="muted">Masukan Anda membantu tim kami membuat CekKaki.id lebih bermanfaat.</p></div>';
    }
    var s = surveyDraft;
    return '<div class="card survey no-print"><h2 class="h3">' + ic('star') + ' Mini-Survei (15 detik)</h2>' +
      '<p class="muted">Bantu kami meningkatkan web ini. Tanpa data pribadi.</p>' +
      '<form data-scope="survey" novalidate onsubmit="return false">' +
      '<fieldset class="q"><legend><span class="q__num">a</span><span>Seberapa mudah web ini digunakan?</span></legend>' +
        '<div class="scale">' + [1, 2, 3, 4, 5].map(function (n) {
          return '<label class="scale__item"><input type="radio" name="mudah" value="' + n + '"' + (s.mudah === String(n) ? ' checked' : '') + '><span>' + n + '</span></label>';
        }).join('') + '</div><div class="scale__legend"><span>Sangat sulit</span><span>Sangat mudah</span></div></fieldset>' +
      '<fieldset class="q"><legend><span class="q__num">b</span><span>Apakah Anda jadi lebih paham tanda bahaya kaki/ginjal diabetes?</span></legend>' +
        '<div class="options options--3">' + radio('paham', 'Ya', 'Ya', s.paham === 'Ya') + radio('paham', 'Cukup', 'Cukup', s.paham === 'Cukup') + radio('paham', 'Tidak', 'Tidak', s.paham === 'Tidak') + '</div></fieldset>' +
      '<fieldset class="q"><legend><span class="q__num">c</span><span>Saran singkat untuk perbaikan <em class="opt">opsional</em></span></legend>' +
        '<textarea name="saran" rows="3" maxlength="300" placeholder="Tulis saran Anda di sini…">' + esc(s.saran) + '</textarea></fieldset>' +
      '<p class="q__error q__error--block" id="survey-error" hidden>' + ic('alert-circle') + ' Mohon jawab pertanyaan (a) dan (b).</p>' +
      '<button type="button" class="btn btn-primary btn-block" data-action="survey-submit">Kirim Masukan ' + ic('arrow-right') + '</button>' +
      '</form></div>';
  }

  function submitSurvey() {
    var s = surveyDraft;
    var err = document.getElementById('survey-error');
    if (!s.mudah || !s.paham) {
      if (err) err.hidden = false;
      return;
    }
    var f = store.get(K.foot, null), k = store.get(K.kidney, null);
    var payload = {
      timestamp: new Date().toISOString(),
      kemudahan: Number(s.mudah),
      pemahaman: s.paham,
      saran: s.saran.slice(0, 300),
      peran: getRole(),
      risiko_kaki: f ? f.category : '',
      risiko_ginjal: k ? k.category : ''
    };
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
    '': 'CekKaki.id — Deteksi Dini Kaki & Ginjal Diabetik',
    'cek-kaki': 'Skrining Risiko Kaki — CekKaki.id',
    'cek-ginjal': 'Cek Risiko Ginjal — CekKaki.id',
    'edukasi': 'Edukasi & Video — CekKaki.id',
    'darurat': 'Darurat & Rujukan — CekKaki.id',
    'foto-kaki': 'Cek Foto Kaki (AI) — CekKaki.id',
    'hasil': 'Ringkasan & Survei — CekKaki.id'
  };
  var ROUTES = { '': renderHome, 'cek-kaki': renderFoot, 'cek-ginjal': renderKidney, 'edukasi': renderEdu, 'darurat': renderEmergency, 'hasil': renderResult, 'foto-kaki': renderPhoto };
  var lastPath = null, lastSub = '';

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
    var fn = ROUTES.hasOwnProperty(r.path) ? ROUTES[r.path] : renderNotFound;
    var samePage = r.path === lastPath && (r.path !== 'foto-kaki' || r.sub === lastSub);
    if (r.path !== 'hasil') surveyJustSent = false;
    document.title = r.path === 'foto-kaki' && r.sub === 'proses' ? 'Proses Analisis & Validasi Model — CekKaki.id' : (TITLES[r.path] || 'CekKaki.id');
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
      if (h1 && lastPath !== null) { try { h1.focus({ preventScroll: true }); } catch (e) { h1.focus(); } }
      trackPage(r.path);
    }
    lastPath = r.path;
    lastSub = r.sub;
  }

  function go(hash) {
    if (location.hash === hash) router();
    else location.hash = hash;
  }

  function rerenderAndTop() {
    router();
    var top = app.querySelector('.stepper') || app;
    var y = top.getBoundingClientRect().top + window.pageYOffset - 90;
    window.scrollTo(0, Math.max(0, y));
  }

  /* =========================================================
   *  AKSI (event delegation)
   * ======================================================= */
  var ACTIONS = {
    'start-foot': function () {
      footState = newFootState();
      go('#/cek-kaki');
      if (lastPath === 'cek-kaki') window.scrollTo(0, 0);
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
      toast('Peran dipilih: ' + roleLabel(r) + '. Panduan skrining akan menyesuaikan.');
    },
    'foot-next': function () {
      if (footState.step === 1) {
        var miss = D.footQuestions.filter(function (q) { return !footState.answers[q.id]; }).map(function (q) { return q.id; });
        footState.missing = miss;
        if (miss.length) {
          renderFoot();
          var first = document.getElementById('q-' + miss[0]);
          if (first) {
            first.scrollIntoView({ behavior: 'smooth', block: 'center' });
            var inp = first.querySelector('input');
            if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { /* */ } }
          }
          toast('Masih ada ' + miss.length + ' pertanyaan yang belum dijawab.');
          return;
        }
        footState.step = 2;
      } else if (footState.step === 2) {
        footState.ipttSkipped = false;
        footState.step = 3;
      }
      rerenderAndTop();
    },
    'foot-back': function () {
      if (footState.step === 3) footState.step = 2;
      else if (footState.step === 2) footState.step = 1;
      rerenderAndTop();
    },
    'iptt-skip': function () {
      footState.ipttSkipped = true;
      footState.iptt = [false, false, false, false, false, false];
      footState.step = 3;
      rerenderAndTop();
    },
    'toggle-toe': function (el) {
      var i = +el.getAttribute('data-idx');
      if (isNaN(i) || i < 0 || i > 5) return;
      footState.iptt[i] = !footState.iptt[i];
      updateIpttUI();
    },
    'foot-finish': function () {
      if (!footState.visual.length) {
        footState.visualError = true;
        var g = app.querySelector('.visual-grid');
        if (g) { g.classList.add('is-missing'); g.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        toast('Centang minimal satu kondisi kaki.');
        return;
      }
      var res = computeFoot(footState);
      footState.result = res;
      footState.step = 'result';
      store.set(K.foot, res);
      addHistory('kaki', res);
      track('screening_foot_complete', { category: res.category, role: res.role });
      window.scrollTo(0, 0);
      router();
    },
    'foot-restart': function () {
      footState = newFootState();
      router();
      window.scrollTo(0, 0);
    },
    'kidney-submit': function () {
      var a = kidneyState.answers;
      var miss = D.kidneyQuestions.filter(function (q) { return !q.optional && !a[q.id]; }).map(function (q) { return q.id; });
      kidneyState.missing = miss;
      if (miss.length) {
        renderKidney();
        var first = document.getElementById('q-' + miss[0]);
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('Masih ada ' + miss.length + ' pertanyaan yang belum dijawab.');
        return;
      }
      var res = computeKidney(a);
      kidneyState.result = res;
      store.set(K.kidney, res);
      addHistory('ginjal', res);
      track('screening_kidney_complete', { category: res.category });
      window.scrollTo(0, 0);
      router();
    },
    'kidney-restart': function () {
      kidneyState = { answers: {}, missing: [], result: null };
      router();
      window.scrollTo(0, 0);
    },
    'pp': function (el) {
      var i = +el.getAttribute('data-idx');
      if (isNaN(i) || !D.pressurePoints[i]) return;
      ppActive = i;
      Array.prototype.forEach.call(app.querySelectorAll('.pp, .pp-item'), function (n) {
        n.classList.toggle('is-active', +n.getAttribute('data-idx') === i);
      });
      var d = document.getElementById('pp-detail');
      var p = D.pressurePoints[i];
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
      if (!window.confirm('Hapus semua hasil skrining, riwayat, dan checklist di perangkat ini?')) return;
      [K.foot, K.kidney, K.history, K.daily, K.survey, K.photo].forEach(store.del);
      footState = newFootState();
      kidneyState = { answers: {}, missing: [], result: null };
      toast('Semua data di perangkat ini sudah dihapus.');
      router();
    }
  };

  function onClick(e) {
    var el = e.target.closest('[data-action]');
    if (el && app.contains(el)) {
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
      renderPhoto(parseRoute());
      var v = document.getElementById('ph-canvas');
      if (v) v.scrollIntoView({ block: 'nearest' });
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

    if (scope === 'foot1' && t.type === 'radio') {
      footState.answers[t.name] = t.value;
      footState.missing = footState.missing.filter(function (m) { return m !== t.name; });
      if (fs) fs.classList.remove('is-missing');
    } else if (scope === 'kidney' && t.type === 'radio') {
      kidneyState.answers[t.name] = t.value;
      kidneyState.missing = kidneyState.missing.filter(function (m) { return m !== t.name; });
      if (fs) fs.classList.remove('is-missing');
    } else if (scope === 'foot3' && t.type === 'checkbox') {
      var boxes = scopeEl.querySelectorAll('input[name="visual"]');
      if (t.value === 'normal' && t.checked) {
        Array.prototype.forEach.call(boxes, function (b) { if (b.value !== 'normal') b.checked = false; });
      } else if (t.value !== 'normal' && t.checked) {
        Array.prototype.forEach.call(boxes, function (b) { if (b.value === 'normal') b.checked = false; });
      }
      footState.visual = [];
      Array.prototype.forEach.call(boxes, function (b) {
        if (b.checked) footState.visual.push(b.value);
        var card = b.closest('.vcard');
        if (card) card.classList.toggle('is-checked', b.checked);
      });
      if (footState.visual.length) {
        footState.visualError = false;
        var g = scopeEl.querySelector('.visual-grid');
        if (g) g.classList.remove('is-missing');
      }
    } else if (scope === 'survey') {
      if (t.name === 'mudah' || t.name === 'paham') {
        surveyDraft[t.name] = t.value;
        var err = document.getElementById('survey-error');
        if (err && surveyDraft.mudah && surveyDraft.paham) err.hidden = true;
      }
    }
  }

  function onInput(e) {
    if (e.target.name === 'saran' && e.target.closest('[data-scope="survey"]')) surveyDraft.saran = e.target.value;
  }

  function onKeydown(e) {
    /* SVG <g data-action> dapat dioperasikan dengan keyboard (Enter/Spasi) */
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
    document.documentElement.style.fontSize = (SCALES[i] * 100) + '%';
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
    Array.prototype.forEach.call(document.querySelectorAll('[data-icon]'), function (el) {
      el.insertAdjacentHTML('afterbegin', ic(el.getAttribute('data-icon')));
    });

    var fi = store.get(K.font, 0);
    fi = applyFont(typeof fi === 'number' ? fi : 0);
    document.getElementById('font-dec').addEventListener('click', function () {
      fi = applyFont(fi - 1); toast('Ukuran teks: ' + Math.round(SCALES[fi] * 100) + '%');
    });
    document.getElementById('font-inc').addEventListener('click', function () {
      fi = applyFont(fi + 1); toast('Ukuran teks: ' + Math.round(SCALES[fi] * 100) + '%');
    });

    /* CekKaki.id tidak memakai service worker. Hapus service worker sisa aplikasi lain
       yang pernah berjalan di alamat yang sama agar halaman lama tidak muncul lagi. */
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        if (!regs.length) return;
        Promise.all(regs.map(function (r) { return r.unregister(); })).then(function () {
          if (window.caches && caches.keys) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); });
        });
      }).catch(function () { /* abaikan */ });
    }

    /* Manifest hanya dipasang saat dibuka lewat server (http/https) agar tidak ada error CORS di file:// */
    if (/^https?:$/.test(location.protocol)) {
      var mf = document.createElement('link');
      mf.rel = 'manifest';
      mf.href = 'manifest.webmanifest';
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
