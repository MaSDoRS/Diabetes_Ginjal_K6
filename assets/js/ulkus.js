/* CekKaki.id — Analisis foto kaki (deteksi kemungkinan luka) di perangkat. (REVISI v2)
 * Model: MobileNetV2 (transfer learning) -> TensorFlow.js GraphModel, dijalankan di browser.
 * Foto TIDAK dikirim ke server. Seluruh foto di-resize 224x224 (sama seperti saat training).
 * Keluaran model: peta fitur 7x7x1280 + probabilitas. Peta aktivasi (CAM) dihitung dari bobot kepala (head.json).
 * Status: terdeteksi | tidak_yakin | tidak_terdeteksi | foto_buruk   (threshold dari head.json = hasil validasi)
 */
(function (root) {
  'use strict';

  var CFG = {
    modelUrl: 'assets/model/tfjs/model.json',
    headUrl: 'assets/model/tfjs/head.json',
    tfUrl: 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js', // taruh salinan lokal untuk mode offline
    cellRel: 0.6,       // sel ditandai jika aktivasinya >= 60% sel terpanas
    minBright: 55, maxBright: 225, minSharp: 25   // ambang kualitas foto (sesuaikan dengan foto HP sungguhan)
  };

  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

  /* ---- komponen terhubung (4-tetangga) untuk membuat kotak penanda ---- */
  function components(mask, w, h) {
    var lab = new Int32Array(mask.length), comps = [], stack = [];
    for (var i = 0; i < mask.length; i++) {
      if (!mask[i] || lab[i]) continue;
      var id = comps.length + 1, c = { id: id, n: 0, x0: w, y0: h, x1: 0, y1: 0 };
      lab[i] = id; stack.push(i);
      while (stack.length) {
        var p = stack.pop(), x = p % w, y = (p / w) | 0;
        c.n++; if (x < c.x0) c.x0 = x; if (y < c.y0) c.y0 = y; if (x > c.x1) c.x1 = x; if (y > c.y1) c.y1 = y;
        var nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
        for (var k = 0; k < 4; k++) { var q = nb[k]; if (q >= 0 && mask[q] && !lab[q]) { lab[q] = id; stack.push(q); } }
      }
      comps.push(c);
    }
    return { lab: lab, comps: comps };
  }

  /** Inti penilaian (murni, bisa diuji di Node). F: {h,w,c,data} peta fitur; head: isi head.json. */
  function scoreFeatures(F, head, cfg) {
    cfg = cfg || CFG;
    var C = F.c, n = F.h * F.w, wd = head.w_diff, z = new Float32Array(n), mean = 0, zmax = -Infinity, p, c;
    for (p = 0; p < n; p++) {
      var s = 0, o = p * C;
      for (c = 0; c < C; c++) s += F.data[o + c] * wd[c];
      z[p] = s; mean += s / n; if (s > zmax) zmax = s;
    }
    var logit = mean + head.b_diff, prob = sigmoid(logit);
    var heat = new Float32Array(n), lesion = new Uint8Array(n), hi = 0, any = false;
    for (p = 0; p < n; p++) {
      heat[p] = sigmoid(z[p] + head.b_diff);
      if (z[p] >= z[hi]) hi = p;
      if (zmax > 0 && z[p] >= cfg.cellRel * zmax && heat[p] >= 0.5) { lesion[p] = 1; any = true; }
    }
    if (!any) lesion[hi] = 1;
    var cc = components(lesion, F.w, F.h);
    var boxes = cc.comps.sort(function (a, b) { return b.n - a.n; }).slice(0, 4).map(function (k) {
      return { x: k.x0 / F.w, y: k.y0 / F.h, w: (k.x1 - k.x0 + 1) / F.w, h: (k.y1 - k.y0 + 1) / F.h, n: k.n };
    });
    return { prob: prob, logit: logit, heat: heat, lesion: lesion, boxes: boxes, grid: { w: F.w, h: F.h } };
  }

  /** Klasifikasi warna jaringan (merah=granulasi, kuning=slough). Hitam sengaja tidak dipakai (bayangan/latar gelap). */
  function tissueOf(r, g, b) {
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, sat = mx ? (mx - mn) / mx : 0, h = 0;
    if (mx !== mn) {
      if (mx === r) h = 60 * (((g - b) / (mx - mn)) % 6);
      else if (mx === g) h = 60 * ((b - r) / (mx - mn) + 2);
      else h = 60 * ((r - g) / (mx - mn) + 4);
    }
    if (h < 0) h += 360;
    if (sat > 0.45 && (h < 18 || h > 330) && v > 0.3) return 'merah';
    if (sat > 0.38 && h >= 26 && h <= 62 && v > 0.45) return 'kuning';
    return 'lain';
  }

  /** Perhalus kotak: ambil area sel-sel AI (+1 sel di sekelilingnya), lalu rapatkan ke piksel berwarna luka.
   *  rgba: data piksel W x H. Jika tidak ada piksel berwarna luka, pakai kotak sel apa adanya (fallback). */
  function refineBoxes(rgba, W, H, lesion, gw, gh, fallback) {
    var reg = new Uint8Array(gw * gh), x, y, dx, dy;
    for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) if (lesion[y * gw + x])
      for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
        var yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) reg[yy * gw + xx] = 1;
      }
    var m = new Uint8Array(W * H), n = 0, inReg = 0;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var cx = Math.min(gw - 1, Math.floor(x / W * gw)), cy = Math.min(gh - 1, Math.floor(y / H * gh));
      if (!reg[cy * gw + cx]) continue;
      inReg++;
      var o = (y * W + x) * 4;
      if (tissueOf(rgba[o], rgba[o + 1], rgba[o + 2]) !== 'lain') { m[y * W + x] = 1; n++; }
    }
    if (!inReg || n < 0.01 * inReg) return fallback;
    var cc = components(m, W, H), big = 0;
    cc.comps.forEach(function (c) { if (c.n > big) big = c.n; });
    var keep = cc.comps.filter(function (c) { return c.n >= 0.2 * big && c.n >= 0.002 * W * H; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    if (!keep.length) return fallback;
    return keep.map(function (c) {
      return { x: c.x0 / W, y: c.y0 / H, w: (c.x1 - c.x0 + 1) / W, h: (c.y1 - c.y0 + 1) / H, n: c.n };
    });
  }

  /** Status dari probabilitas dan threshold hasil validasi. */
  function classify(prob, head, qualityBad) {
    var thr = head.threshold, lo = head.threshold_recall99;
    if (prob >= thr) return 'terdeteksi';
    if (prob >= lo) return 'tidak_yakin';
    return qualityBad ? 'foto_buruk' : 'tidak_terdeteksi';
  }

  /* ----------------------------------------------------------------- model */
  var _model = null, _loading = null;
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (root.tf) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Gagal memuat TensorFlow.js')); };
      document.head.appendChild(s);
    });
  }
  function loadModel() {
    if (_model) return Promise.resolve(_model);
    if (_loading) return _loading;
    _loading = loadScript(CFG.tfUrl).then(function () {
      return Promise.all([root.tf.loadGraphModel(CFG.modelUrl), fetch(CFG.headUrl).then(function (r) { return r.json(); })]);
    }).then(function (r) { _model = { net: r[0], head: r[1] }; return _model; })
      .catch(function (e) { _loading = null; throw e; });
    return _loading;
  }

  /* ---------------------------------------------------------------- gambar */
  function mkCanvas(w, h) { var c = root.__mkCanvas ? root.__mkCanvas(w, h) : document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function analyze(img, onProgress) {
    var prog = onProgress || function () {};
    prog(5, 'Menyiapkan foto');
    return loadModel().then(function (model) {
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      var r0 = Math.min(1, 1600 / Math.max(iw, ih)), W0 = Math.round(iw * r0), H0 = Math.round(ih * r0);
      var c0 = mkCanvas(W0, H0), x0 = c0.getContext('2d', { willReadFrequently: true });
      x0.drawImage(img, 0, 0, W0, H0);

      // kualitas foto: kecerahan & ketajaman (varians Laplacian pada versi kecil)
      var qs = Math.min(1, 320 / Math.max(W0, H0)), qw = Math.max(8, Math.round(W0 * qs)), qh = Math.max(8, Math.round(H0 * qs));
      var cq = mkCanvas(qw, qh), xq = cq.getContext('2d', { willReadFrequently: true });
      xq.drawImage(c0, 0, 0, qw, qh);
      var dq = xq.getImageData(0, 0, qw, qh).data, gray = new Float32Array(qw * qh), sum = 0, i;
      for (i = 0; i < gray.length; i++) { gray[i] = 0.299 * dq[i * 4] + 0.587 * dq[i * 4 + 1] + 0.114 * dq[i * 4 + 2]; sum += gray[i]; }
      var bright = sum / gray.length, lap = 0, ln = 0;
      for (var y = 1; y < qh - 1; y++) for (var x = 1; x < qw - 1; x++) {
        var p = y * qw + x, L = 4 * gray[p] - gray[p - 1] - gray[p + 1] - gray[p - qw] - gray[p + qw];
        lap += L * L; ln++;
      }
      var sharp = ln ? lap / ln : 0, quality = [];
      if (bright < CFG.minBright) quality.push('Foto terlalu gelap. Dekatkan ke jendela atau lampu.');
      if (bright > CFG.maxBright) quality.push('Foto terlalu terang atau silau. Hindari sinar langsung.');
      if (sharp < CFG.minSharp) quality.push('Foto tampak buram. Fokuskan kamera lalu potret lagi.');
      if (Math.min(iw, ih) < 400) quality.push('Resolusi foto terlalu kecil. Gunakan foto asli dari kamera, bukan tangkapan layar atau kiriman yang sudah dikompres.');
      var qualityBad = quality.length > 0;

      prog(20, 'Menjalankan model AI');
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          try {
            var t0 = Date.now(), tf = root.tf;
            var inp = tf.tidy(function () {
              return tf.browser.fromPixels(c0).toFloat().resizeBilinear([224, 224]).div(127.5).sub(1).expandDims(0);
            });
            var out = model.net.execute(inp), arr = Array.isArray(out) ? out : Object.values(out);
            var ft = arr.filter(function (t) { return t.shape.length === 4; })[0];   // urutan keluaran bisa berbeda -> kenali dari bentuk
            var F = { h: ft.shape[1], w: ft.shape[2], c: ft.shape[3], data: ft.dataSync() };
            inp.dispose(); arr.forEach(function (t) { t.dispose(); });
            prog(80, 'Menghitung peta luka');
            var sc = scoreFeatures(F, model.head, CFG);
            var status = classify(sc.prob, model.head, qualityBad);
            var show = status === 'terdeteksi' || status === 'tidak_yakin';
            if (show) {
              var rs = Math.min(1, 200 / Math.max(W0, H0)), rw = Math.max(8, Math.round(W0 * rs)), rh = Math.max(8, Math.round(H0 * rs));
              var cr = mkCanvas(rw, rh), xr = cr.getContext('2d', { willReadFrequently: true });
              xr.drawImage(c0, 0, 0, rw, rh);
              sc.boxes = refineBoxes(xr.getImageData(0, 0, rw, rh).data, rw, rh, sc.lesion, sc.grid.w, sc.grid.h, sc.boxes);
            }
            var stages = {
              original: c0,
              heat: drawHeat(c0, sc.heat, sc.grid.w, sc.grid.h),
              final: drawFinal(c0, sc.heat, sc.lesion, sc.grid.w, sc.grid.h, sc.boxes, show)
            };
            stages.mask = stages.roi = stages.original; stages.windows = stages.features = stages.heat;  // alias sementara
            prog(100, 'Selesai');
            resolve({
              status: status, isUlcer: status === 'terdeteksi', prob: sc.prob,
              confidence: status === 'terdeteksi' ? sc.prob : 1 - sc.prob,
              boxes: show ? sc.boxes : [], lesions: show ? sc.boxes.length : 0,
              quality: quality, qualityBad: qualityBad, brightness: bright, sharpness: sharp,
              thresholds: { detect: model.head.threshold, unsure: model.head.threshold_recall99 },
              // kompatibilitas sementara dengan UI lama (HAPUS setelah halaman hasil diperbarui)
              severity: status === 'terdeteksi' ? 'biasa' : status === 'tidak_terdeteksi' ? 'normal' : 'tidak_jelas',
              reasons: [], size: { w: W0, h: H0 }, ms: Date.now() - t0, stages: stages,
              // field lama yang masih dibaca halaman lama (HAPUS setelah halaman hasil diperbarui)
              tissue: { merah: 0, kuning: 0, hitam: 0 }, areaFrac: 0, skinFrac: 1, roiFound: true,
              roi: { x: 0, y: 0, w: W0, h: H0 }, grid: { w: sc.grid.w, h: sc.grid.h, win: sc.grid.w, windows: 1 },
              windowsPositive: status === 'terdeteksi' ? 1 : 0, temperature: 1, model: { params: 0, trained: '' }
            });
          } catch (e) { reject(e); }
        }, 30);
      });
    });
  }

  /* -------------------------------------------------------------- gambar hasil */
  function heatColor(v) {
    var r, g, b;
    if (v < 0.5) { r = 30 + v * 2 * 225; g = 80 + v * 2 * 175; b = 200 - v * 2 * 150; }
    else { r = 255; g = 255 - (v - 0.5) * 2 * 215; b = 50 - (v - 0.5) * 2 * 30; }
    return [r | 0, g | 0, b | 0];
  }
  function upsample(grid, gw, gh, W, H) {
    var out = new Float32Array(W * H);
    for (var y = 0; y < H; y++) {
      var gy = (y + 0.5) / H * gh - 0.5, y0 = Math.max(0, Math.floor(gy)), y1 = Math.min(gh - 1, y0 + 1), fy = Math.min(1, Math.max(0, gy - y0));
      for (var x = 0; x < W; x++) {
        var gx = (x + 0.5) / W * gw - 0.5, x0 = Math.max(0, Math.floor(gx)), x1 = Math.min(gw - 1, x0 + 1), fx = Math.min(1, Math.max(0, gx - x0));
        out[y * W + x] = (grid[y0 * gw + x0] * (1 - fx) + grid[y0 * gw + x1] * fx) * (1 - fy) + (grid[y1 * gw + x0] * (1 - fx) + grid[y1 * gw + x1] * fx) * fy;
      }
    }
    return out;
  }
  function scaled(src, maxW) {
    var r = Math.min(1, maxW / src.width), c = mkCanvas(Math.round(src.width * r), Math.round(src.height * r));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  function drawHeat(base, heat, gw, gh) {
    var c = scaled(base, 640), x = c.getContext('2d', { willReadFrequently: true });
    var d = x.getImageData(0, 0, c.width, c.height), up = upsample(heat, gw, gh, c.width, c.height);
    for (var i = 0; i < up.length; i++) {
      var col = heatColor(up[i]), a = 0.5;
      d.data[i * 4] = d.data[i * 4] * (1 - a) + col[0] * a;
      d.data[i * 4 + 1] = d.data[i * 4 + 1] * (1 - a) + col[1] * a;
      d.data[i * 4 + 2] = d.data[i * 4 + 2] * (1 - a) + col[2] * a;
    }
    x.putImageData(d, 0, 0);
    return c;
  }
  function roundRect(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }
  function fitWidth(src, W) {   // selalu skala ke lebar W (naik/turun) agar penanda proporsional di foto kecil maupun besar
    var c = mkCanvas(W, Math.round(src.height * W / src.width)), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  function drawFinal(base, heat, lesion, gw, gh, boxes, show) {
    var c = fitWidth(base, 900), x = c.getContext('2d', { willReadFrequently: true });
    if (!show) return c;
    var d = x.getImageData(0, 0, c.width, c.height), lm = new Float32Array(lesion.length), i;
    for (i = 0; i < lm.length; i++) lm[i] = lesion[i];
    var ul = upsample(lm, gw, gh, c.width, c.height);
    for (i = 0; i < ul.length; i++) {
      var a = Math.max(0, Math.min(1, (ul[i] - 0.25) * 1.6)) * 0.25;
      if (a <= 0) continue;
      d.data[i * 4] = d.data[i * 4] * (1 - a) + 239 * a;
      d.data[i * 4 + 1] = d.data[i * 4 + 1] * (1 - a) + 68 * a;
      d.data[i * 4 + 2] = d.data[i * 4 + 2] * (1 - a) + 68 * a;
    }
    x.putImageData(d, 0, 0);
    var lw = 3, r = 11;                                   // garis & badge kecil, tidak menutupi luka
    boxes.forEach(function (b, k) {
      var x0 = Math.max(lw, b.x * c.width), y0 = Math.max(lw, b.y * c.height);
      var x1 = Math.min(c.width - lw, (b.x + b.w) * c.width), y1 = Math.min(c.height - lw, (b.y + b.h) * c.height);
      x.lineWidth = lw + 2; x.strokeStyle = 'rgba(255,255,255,.9)'; x.setLineDash([]); roundRect(x, x0, y0, x1 - x0, y1 - y0, 6); x.stroke();
      x.strokeStyle = '#dc2626'; x.lineWidth = lw; x.setLineDash([9, 6]); roundRect(x, x0, y0, x1 - x0, y1 - y0, 6); x.stroke(); x.setLineDash([]);
      var cx = Math.min(c.width - r - 2, Math.max(r + 2, x0)), cy = Math.min(c.height - r - 2, Math.max(r + 2, y0 - r - 2));  // badge di atas sudut kotak
      x.fillStyle = '#dc2626'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = '#fff'; x.font = 'bold 13px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(k + 1), cx, cy + 1);
    });
    return c;
  }


  var api = { loadModel: loadModel, analyze: analyze, CFG: CFG, _internal: { scoreFeatures: scoreFeatures, classify: classify, components: components, refineBoxes: refineBoxes, tissueOf: tissueOf, drawFinal: drawFinal } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CekUlkus = api;
})(typeof window !== 'undefined' ? window : globalThis);
