/*
 * Ilustrasi SVG langkah pertolongan pertama menutup luka.
 * Dipakai oleh aplikasi (app.js) dan poster (assets/poster/).
 */
(function () {
  'use strict';
  var SKIN = '#FCE3D3', SKIN_LINE = '#E3AE8D';
  var SIDE_FOOT = 'M14 80h96c14 0 22-5 22-12 0-6-6-9-16-11l-30-7c-8-15-16-21-28-21H40c-14 0-22 10-24 26z';
  function sideFoot(extra) {
    return '<path d="' + SIDE_FOOT + '" fill="' + SKIN + '" stroke="' + SKIN_LINE + '" stroke-width="2.5"/>' + (extra || '');
  }
  var WOUND = '<ellipse cx="96" cy="56" rx="9" ry="5" fill="#DC2626"/><ellipse cx="96" cy="56" rx="4" ry="2.2" fill="#7F1D1D"/>';
  function faArt(name) {
    var g = '';
    switch (name) {
      case 'cuci':
        g = '<rect x="62" y="8" width="32" height="9" rx="3" fill="#94A3B8"/><rect x="86" y="14" width="8" height="12" rx="2" fill="#94A3B8"/>' +
          '<path d="M90 30q-4 6 0 9q4-3 0-9z" fill="#38BDF8"/><path d="M90 42q-3 5 0 7q3-2 0-7z" fill="#38BDF8"/>' +
          '<ellipse cx="68" cy="68" rx="24" ry="12" transform="rotate(-22 68 68)" fill="' + SKIN + '" stroke="' + SKIN_LINE + '" stroke-width="2.5"/>' +
          '<ellipse cx="96" cy="68" rx="24" ry="12" transform="rotate(22 96 68)" fill="' + SKIN + '" stroke="' + SKIN_LINE + '" stroke-width="2.5"/>' +
          '<circle cx="62" cy="56" r="5" fill="#fff" stroke="#7DD3FC" stroke-width="2"/><circle cx="104" cy="54" r="4" fill="#fff" stroke="#7DD3FC" stroke-width="2"/><circle cx="82" cy="50" r="3.5" fill="#fff" stroke="#7DD3FC" stroke-width="2"/>';
        break;
      case 'bilas':
        g = sideFoot(WOUND) +
          '<g transform="translate(-6 14) rotate(35 70 14)"><rect x="58" y="-4" width="24" height="36" rx="5" fill="#E0F2FE" stroke="#0284C7" stroke-width="2.5"/><rect x="64" y="-10" width="12" height="7" rx="2" fill="#0284C7"/><text x="70" y="18" text-anchor="middle" font-size="8" font-weight="700" fill="#0369A1" font-family="Arial">NaCl</text></g>' +
          '<path d="M84 40q5 6 10 11" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" fill="none"/>';
        break;
      case 'keringkan':
        g = sideFoot(WOUND) +
          '<g transform="rotate(-12 120 44)"><rect x="106" y="28" width="30" height="24" rx="3" fill="#fff" stroke="#94A3B8" stroke-width="2"/><path d="M106 36h30M106 44h30M116 28v24M126 28v24" stroke="#E2E8F0" stroke-width="1.5"/></g>' +
          '<path d="M140 20l-5 6M146 30l-7 3" stroke="#0F766E" stroke-width="2.5" stroke-linecap="round"/>';
        break;
      case 'tutup':
        g = sideFoot('<rect x="82" y="46" width="28" height="20" rx="3" fill="#fff" stroke="#94A3B8" stroke-width="2"/><path d="M82 52h28M82 60h28M91 46v20M101 46v20" stroke="#E2E8F0" stroke-width="1.5"/>' +
          '<rect x="74" y="48" width="12" height="7" rx="2" fill="#F5D0A9" stroke="#D6A77A" stroke-width="1.5"/><rect x="106" y="56" width="12" height="7" rx="2" fill="#F5D0A9" stroke="#D6A77A" stroke-width="1.5"/>') +
          '<circle cx="138" cy="22" r="11" fill="#15803D"/><path d="m132 22 4 4 8-8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
      case 'istirahat':
        g = '<rect x="14" y="70" width="104" height="18" rx="9" fill="#BFDBFE" stroke="#60A5FA" stroke-width="2"/>' +
          '<g transform="translate(0 -12)">' + sideFoot('<rect x="84" y="48" width="22" height="15" rx="3" fill="#fff" stroke="#94A3B8" stroke-width="2"/>') + '</g>' +
          '<circle cx="140" cy="26" r="14" fill="#fff" stroke="#DC2626" stroke-width="3"/><path d="M136 18c-3 0-4 3-4 6 0 3 2 5 2 8s1 4 3 4 2-2 2-4-1-4-1-7 0-7-2-7z" fill="#475569"/><path d="m130 16 20 20" stroke="#DC2626" stroke-width="3"/>';
        break;
      case 'faskes':
        g = '<rect x="46" y="26" width="68" height="62" rx="4" fill="#fff" stroke="#0F766E" stroke-width="2.5"/><path d="M40 30l40-20 40 20" fill="none" stroke="#0F766E" stroke-width="2.5" stroke-linejoin="round"/>' +
          '<rect x="72" y="34" width="16" height="16" rx="2" fill="#DC2626"/><path d="M80 37v10M75 42h10" stroke="#fff" stroke-width="3"/>' +
          '<rect x="70" y="66" width="20" height="22" rx="2" fill="#CCFBF1" stroke="#0F766E" stroke-width="2"/>' +
          '<rect x="52" y="56" width="12" height="10" rx="1.5" fill="#CCFBF1"/><rect x="96" y="56" width="12" height="10" rx="1.5" fill="#CCFBF1"/>';
        break;
    }
    return '<svg class="fa-art" viewBox="0 0 160 100" role="img" aria-hidden="true" focusable="false"><rect width="160" height="100" rx="14" fill="#F0FDFA"/>' + g + '</svg>';
  }

  window.CekIlustrasi = { faArt: faArt };
})();
