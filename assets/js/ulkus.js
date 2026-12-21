/* CekKaki.my.id — Analisis foto kaki (deteksi kemungkinan ulkus) di perangkat.
 * Tidak ada foto yang dikirim ke server: semua dihitung di browser.
 * Model: CNN hibrida (blok paralel + residual + GAP) hasil training di folder dataset,
 * bobot dimuat dari assets/model/ulkus-model.js (window.CEKKAKI_MODEL).
 * Bisa juga dipakai di Node (module.exports) untuk uji kesamaan dengan Keras.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ CNN */
  function samePad(inp, k, s, dil) {
    var out = Math.ceil(inp / s);
    var eff = (k - 1) * dil + 1;
    var total = Math.max((out - 1) * s + eff - inp, 0);
    return { out: out, before: Math.floor(total / 2) };
  }

  function conv(t, op, W) {
    var k = op.k, s = op.s, cin = op.cin, cout = op.cout;
    var ph = samePad(t.h, k, s, 1), pw = samePad(t.w, k, s, 1);
    var H = ph.out, Wd = pw.out, out = new Float32Array(H * Wd * cout);
    var w = W.subarray(op.w[0], op.w[0] + op.w[1]), b = W.subarray(op.b[0], op.b[0] + op.b[1]);
    var inp = t.data, ih = t.h, iw = t.w;
    if (k === 1 && s === 1) {
      for (var p = 0, n = H * Wd; p < n; p++) {
        var o = p * cout, ii = p * cin;
        for (var co = 0; co < cout; co++) out[o + co] = b[co];
        for (var ci = 0; ci < cin; ci++) {
          var v = inp[ii + ci];
          if (v === 0) continue;
          var wo = ci * cout;
          for (co = 0; co < cout; co++) out[o + co] += v * w[wo + co];
        }
      }
    } else {
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < Wd; x++) {
          var ob = (y * Wd + x) * cout;
          for (co = 0; co < cout; co++) out[ob + co] = b[co];
          for (var ky = 0; ky < k; ky++) {
            var yy = y * s + ky - ph.before;
            if (yy < 0 || yy >= ih) continue;
            for (var kx = 0; kx < k; kx++) {
              var xx = x * s + kx - pw.before;
              if (xx < 0 || xx >= iw) continue;
              var ib = (yy * iw + xx) * cin, wb = (ky * k + kx) * cin * cout;
              for (ci = 0; ci < cin; ci++) {
                v = inp[ib + ci];
                if (v === 0) continue;
                var wr = wb + ci * cout;
                for (co = 0; co < cout; co++) out[ob + co] += v * w[wr + co];
              }
            }
          }
        }
      }
    }
    if (op.relu) for (var i = 0; i < out.length; i++) if (out[i] < 0) out[i] = 0;
    return { h: H, w: Wd, c: cout, data: out };
  }

  function dwconv(t, op, W) {
    var k = op.k, s = op.s, d = op.dil || 1, C = op.c;
    var ph = samePad(t.h, k, s, d), pw = samePad(t.w, k, s, d);
    var H = ph.out, Wd = pw.out, out = new Float32Array(H * Wd * C);
    var w = W.subarray(op.w[0], op.w[0] + op.w[1]), b = W.subarray(op.b[0], op.b[0] + op.b[1]);
    var inp = t.data, ih = t.h, iw = t.w;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < Wd; x++) {
        var ob = (y * Wd + x) * C, c;
        for (c = 0; c < C; c++) out[ob + c] = b[c];
        for (var ky = 0; ky < k; ky++) {
          var yy = y * s + ky * d - ph.before;
          if (yy < 0 || yy >= ih) continue;
          for (var kx = 0; kx < k; kx++) {
            var xx = x * s + kx * d - pw.before;
            if (xx < 0 || xx >= iw) continue;
            var ib = (yy * iw + xx) * C, wb = (ky * k + kx) * C;
            for (c = 0; c < C; c++) out[ob + c] += inp[ib + c] * w[wb + c];
          }
        }
      }
    }
    if (op.relu) for (var i = 0; i < out.length; i++) if (out[i] < 0) out[i] = 0;
    return { h: H, w: Wd, c: C, data: out };
  }

  function pool(t) {
    var H = Math.floor(t.h / 2), Wd = Math.floor(t.w / 2), C = t.c, out = new Float32Array(H * Wd * C);
    for (var y = 0; y < H; y++) for (var x = 0; x < Wd; x++) {
      var o = (y * Wd + x) * C;
      var a = ((2 * y) * t.w + 2 * x) * C, b = a + C, c2 = a + t.w * C, d = c2 + C;
      for (var c = 0; c < C; c++) {
        var m = t.data[a + c];
        if (t.data[b + c] > m) m = t.data[b + c];
        if (t.data[c2 + c] > m) m = t.data[c2 + c];
        if (t.data[d + c] > m) m = t.data[d + c];
        out[o + c] = m;
      }
    }
    return { h: H, w: Wd, c: C, data: out };
  }

  function concat(ts) {
    var H = ts[0].h, Wd = ts[0].w, C = 0, i;
    for (i = 0; i < ts.length; i++) C += ts[i].c;
    var out = new Float32Array(H * Wd * C);
    for (var p = 0; p < H * Wd; p++) {
      var o = p * C;
      for (i = 0; i < ts.length; i++) {
        var t = ts[i], src = p * t.c;
        for (var c = 0; c < t.c; c++) out[o++] = t.data[src + c];
      }
    }
    return { h: H, w: Wd, c: C, data: out };
  }

  function add(a, b, relu) {
    var out = new Float32Array(a.data.length);
    for (var i = 0; i < out.length; i++) {
      var v = a.data[i] + b.data[i];
      out[i] = relu && v < 0 ? 0 : v;
    }
    return { h: a.h, w: a.w, c: a.c, data: out };
  }

  /* Percepatan: beberapa konvolusi 1x1 yang membaca tensor yang sama (cabang blok + jalur pintas)
   * dihitung sekaligus. Input dibaca sekali dan nilai nol (hasil ReLU) dilewati sekali untuk semua
   * cabang. Urutan penjumlahan per keluaran tetap sama, jadi hasilnya identik dengan versi terpisah. */
  function fusePlan(model) {
    if (model._fuse) return model._fuse;
    var W = model.weights, groups = {}, plan = {};
    model.spec.ops.forEach(function (o) {
      if (o.op === 'conv' && o.k === 1 && o.s === 1) (groups[o.src] = groups[o.src] || []).push(o);
    });
    Object.keys(groups).forEach(function (src) {
      var g = groups[src];
      if (g.length < 2) return;
      var cin = g[0].cin, tot = 0, off = 0, k, ci, c;
      for (k = 0; k < g.length; k++) tot += g[k].cout;
      var w = new Float32Array(cin * tot), b = new Float32Array(tot), offs = [];
      for (k = 0; k < g.length; k++) {
        var o = g[k], wo = W.subarray(o.w[0], o.w[0] + o.w[1]);
        for (ci = 0; ci < cin; ci++) for (c = 0; c < o.cout; c++) w[ci * tot + off + c] = wo[ci * o.cout + c];
        for (c = 0; c < o.cout; c++) b[off + c] = W[o.b[0] + c];
        offs.push(off); off += o.cout;
      }
      plan[src] = { g: g, offs: offs, cin: cin, tot: tot, w: w, b: b };
    });
    model._fuse = plan;
    return plan;
  }

  function convGroup(t, P, env) {
    var n = t.h * t.w, cin = P.cin, tot = P.tot, w = P.w, b = P.b, inp = t.data, acc = new Float32Array(tot);
    var g = P.g, outs = [], k, c;
    for (k = 0; k < g.length; k++) outs.push(new Float32Array(n * g[k].cout));
    for (var p = 0; p < n; p++) {
      acc.set(b);
      var ii = p * cin;
      for (var ci = 0; ci < cin; ci++) {
        var v = inp[ii + ci];
        if (v === 0) continue;
        var wo = ci * tot;
        for (c = 0; c < tot; c++) acc[c] += v * w[wo + c];
      }
      for (k = 0; k < g.length; k++) {
        var oc = g[k].cout, off = P.offs[k], dst = outs[k], ob = p * oc, relu = g[k].relu;
        for (c = 0; c < oc; c++) { var a = acc[off + c]; dst[ob + c] = relu && a < 0 ? 0 : a; }
      }
    }
    for (k = 0; k < g.length; k++) env[g[k].dst] = { h: t.h, w: t.w, c: g[k].cout, data: outs[k] };
  }

  /** Jalankan satu operasi; hasil disimpan di env[op.dst]. */
  function runOp(model, env, op) {
    if (env[op.dst]) return;                       // sudah dihitung bersama kelompoknya
    var W = model.weights, plan = fusePlan(model);
    if (op.op === 'conv' && op.k === 1 && op.s === 1 && plan[op.src]) return convGroup(env[op.src], plan[op.src], env);
    var r;
    if (op.op === 'conv') r = conv(env[op.src], op, W);
    else if (op.op === 'dw') r = dwconv(env[op.src], op, W);
    else if (op.op === 'pool') r = pool(env[op.src]);
    else if (op.op === 'concat') r = concat(op.srcs.map(function (s) { return env[s]; }));
    else if (op.op === 'add') r = add(env[op.a], env[op.b], op.relu);
    else throw new Error('op tidak dikenal: ' + op.op);
    env[op.dst] = r;
  }

  /** Jalankan batang CNN. input: {h,w,c:3,data} sudah dinormalisasi. onStep(i,n) opsional. */
  function runTrunk(model, input, onStep) {
    var env = { img: input }, ops = model.spec.ops;
    for (var i = 0; i < ops.length; i++) {
      runOp(model, env, ops[i]);
      if (onStep) onStep(i + 1, ops.length, ops[i]);
    }
    return { feat: env[model.spec.feature], env: env };
  }

  /** Logit per-sel (Class Activation Map): z = F·(w_ulkus - w_normal). */
  function cellScores(model, F) {
    var fc = model.spec.fc, W = model.weights, C = F.c;
    var w = W.subarray(fc.w[0], fc.w[0] + fc.w[1]), b = W.subarray(fc.b[0], fc.b[0] + fc.b[1]);
    var dw = new Float32Array(C);
    for (var c = 0; c < C; c++) dw[c] = w[c * 2 + 1] - w[c * 2];
    var z = new Float32Array(F.h * F.w);
    for (var p = 0; p < z.length; p++) {
      var s = 0, o = p * C;
      for (c = 0; c < C; c++) s += F.data[o + c] * dw[c];
      z[p] = s;
    }
    return { z: z, bias: b[1] - b[0], h: F.h, w: F.w };
  }

  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

  /** Klasifikasi satu patch 224x224 (uji kesamaan). Mengembalikan logit [normal, ulkus]. */
  function classifyPatch(model, input) {
    var F = runTrunk(model, input).feat, fc = model.spec.fc, W = model.weights, C = F.c;
    var g = new Float32Array(C), n = F.h * F.w;
    for (var p = 0; p < n; p++) for (var c = 0; c < C; c++) g[c] += F.data[p * C + c] / n;
    var out = [];
    for (var j = 0; j < fc.out; j++) {
      var s = W[fc.b[0] + j];
      for (c = 0; c < C; c++) s += g[c] * W[fc.w[0] + c * fc.out + j];
      out.push(s);
    }
    return out;
  }

  /* --------------------------------------------------------------- model */
  function b64ToF32(b64) {
    var bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Float32Array(u8.buffer);
  }

  var _model = null, _loading = null;
  function loadModel(src) {
    if (_model) return Promise.resolve(_model);
    if (_loading) return _loading;
    _loading = new Promise(function (resolve, reject) {
      function ready() {
        var M = root.CEKKAKI_MODEL;
        if (!M) return reject(new Error('Model tidak ditemukan'));
        _model = { spec: M.spec, weights: b64ToF32(M.b64) };
        resolve(_model);
      }
      if (root.CEKKAKI_MODEL) return ready();
      var s = document.createElement('script');
      s.src = src || 'assets/model/ulkus-model.js';
      s.onload = ready;
      s.onerror = function () { _loading = null; reject(new Error('Gagal memuat model')); };
      document.head.appendChild(s);
    });
    return _loading;
  }

  /* -------------------------------------------------------- pengolahan citra */
  // Segmentasi kulit/kaki: aturan YCbCr (Chai & Ngan) + warna luka (merah/kuning/hitam di dalam kulit).
  function isSkin(r, g, b) {
    var y = 0.299 * r + 0.587 * g + 0.114 * b;
    var cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    var cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    return y > 40 && cr >= 133 && cr <= 185 && cb >= 72 && cb <= 135;
  }

  function tissueOf(r, g, b) {
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0, h = 0;
    if (mx !== mn) {
      if (mx === r) h = 60 * (((g - b) / (mx - mn)) % 6);
      else if (mx === g) h = 60 * ((b - r) / (mx - mn) + 2);
      else h = 60 * ((r - g) / (mx - mn) + 4);
    }
    if (h < 0) h += 360;
    if (v < 0.25) return 'hitam';                                    // nekrosis/eschar
    if (s > 0.45 && (h < 18 || h > 330) && v > 0.3) return 'merah';  // granulasi
    if (s > 0.38 && h >= 26 && h <= 62 && v > 0.45) return 'kuning'; // slough/fibrin
    return 'lain';
  }

  /** Dilasi/erosi biner sederhana pada grid kecil. */
  function morph(mask, w, h, r, dilate) {
    var out = new Uint8Array(mask.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var hit = !dilate;
      for (var dy = -r; dy <= r && hit !== dilate; dy++) for (var dx = -r; dx <= r; dx++) {
        var yy = y + dy, xx = x + dx, v = (yy < 0 || xx < 0 || yy >= h || xx >= w) ? 0 : mask[yy * w + xx];
        if (dilate && v) { hit = true; break; }
        if (!dilate && !v) { hit = false; break; }
      }
      out[y * w + x] = hit ? 1 : 0;
    }
    return out;
  }

  /** Komponen terhubung (4-tetangga). Mengembalikan label & daftar komponen. */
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

  /** Tutup lubang di dalam masker kaki (luka merah tua/hitam sering gagal aturan warna kulit).
   *  Daerah kosong yang menyentuh tepi foto dianggap latar dan tidak diisi. */
  function fillHoles(mask, w, h, maxPx) {
    var inv = new Uint8Array(mask.length), out = new Uint8Array(mask), i;
    for (i = 0; i < mask.length; i++) inv[i] = mask[i] ? 0 : 1;
    var cc = components(inv, w, h);
    for (i = 0; i < mask.length; i++) {
      if (!inv[i]) continue;
      var c = cc.comps[cc.lab[i] - 1];
      var touchesEdge = c.x0 === 0 || c.y0 === 0 || c.x1 === w - 1 || c.y1 === h - 1;
      if (!touchesEdge && c.n <= maxPx) out[i] = 1;
    }
    return out;
  }

  /* ------------------------------------------------------------- analisis */
  var CFG = {
    longSide: 896,      // sisi panjang ROI kaki setelah resize (skala mirip patch training)
    minSide: 224,
    thr: 0.5,           // di bawah ini: normal. Antara thr dan thrUlcer: ragu (foto ulang)
    thrUlcer: 0.85,     // mulai dari sini: dinyatakan ulkus (nilai awal, setel lewat training/evaluasi_foto.html)
    minWindows: 1,      // skor foto = peluang jendela ke-N tertinggi (1 = jendela tertinggi)
    minFoot: 0.10,      // jendela dengan area kaki kurang dari 10% diabaikan (latar)
    maxHole: 0.30,      // lubang masker sampai 30% luas kaki ditutup (luka/nekrosis bukan latar)
    cellThr: 0.7,       // ambang peta aktivasi per sel (CAM terkalibrasi)
    minWoundInCell: 0.12, // sel lesi minimal berisi 12% piksel berwarna luka
    severe: { area: 0.10, black: 0.25, multiN: 2, multiArea: 0.05 }
  };

  /** Nilai inferensi yang ikut tersimpan di model (spec.infer) menimpa CFG, supaya training & aplikasi
   *  tidak bisa berbeda. Model lama tanpa spec.infer memakai nilai CFG di atas. */
  function applyInfer(spec) {
    var s = spec && spec.infer;
    if (!s) return;
    ['longSide', 'thr', 'thrUlcer', 'minWindows', 'minFoot'].forEach(function (k) {
      if (typeof s[k] === 'number') CFG[k] = s[k];
    });
  }

  function px(ctx, w, h) { return ctx.getImageData(0, 0, w, h).data; }

  function mkCanvas(w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }

  /**
   * Analisis lengkap. img: HTMLImageElement/Canvas/ImageBitmap.
   * onProgress(pct, label). Mengembalikan objek hasil + kanvas tiap tahap.
   */
  function analyze(img, onProgress) {
    var prog = onProgress || function () {};
    return loadModel().then(function (model) {
      var spec = model.spec, T = spec.temperature || 1;
      applyInfer(spec);
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      var stages = {};

      // ---- 1. Pra-pemrosesan: batasi ukuran, ukur kualitas foto
      prog(5, 'Menyiapkan foto');
      var maxIn = 1600, r0 = Math.min(1, maxIn / Math.max(iw, ih));
      var W0 = Math.round(iw * r0), H0 = Math.round(ih * r0);
      var c0 = mkCanvas(W0, H0), x0 = c0.getContext('2d', { willReadFrequently: true });
      x0.drawImage(img, 0, 0, W0, H0);
      stages.original = c0;

      // kualitas: kecerahan & ketajaman (varians Laplacian) pada versi kecil
      var qs = Math.min(1, 320 / Math.max(W0, H0)), qw = Math.max(8, Math.round(W0 * qs)), qh = Math.max(8, Math.round(H0 * qs));
      var cq = mkCanvas(qw, qh), xq = cq.getContext('2d', { willReadFrequently: true });
      xq.drawImage(c0, 0, 0, qw, qh);
      var dq = px(xq, qw, qh), gray = new Float32Array(qw * qh), sum = 0, i;
      for (i = 0; i < gray.length; i++) { gray[i] = 0.299 * dq[i * 4] + 0.587 * dq[i * 4 + 1] + 0.114 * dq[i * 4 + 2]; sum += gray[i]; }
      var bright = sum / gray.length, lap = 0, ln = 0;
      for (var y = 1; y < qh - 1; y++) for (var x = 1; x < qw - 1; x++) {
        var p = y * qw + x, L = 4 * gray[p] - gray[p - 1] - gray[p + 1] - gray[p - qw] - gray[p + qw];
        lap += L * L; ln++;
      }
      var sharp = ln ? lap / ln : 0;

      // ---- 2. Segmentasi kaki (kulit) -> ROI
      prog(12, 'Mencari area kaki');
      var sm = new Uint8Array(qw * qh), skinN = 0;
      for (i = 0; i < sm.length; i++) {
        var R = dq[i * 4], G = dq[i * 4 + 1], B = dq[i * 4 + 2];
        sm[i] = isSkin(R, G, B) ? 1 : 0;
      }
      sm = morph(morph(sm, qw, qh, 2, true), qw, qh, 2, false);   // closing
      var cc = components(sm, qw, qh), big = null;
      cc.comps.forEach(function (c) { if (!big || c.n > big.n) big = c; });
      var skinMask = new Uint8Array(qw * qh);
      if (big) {
        // simpan komponen besar (>= 15% dari terbesar) agar dua kaki tetap tercakup
        var keep = {};
        cc.comps.forEach(function (c) { if (c.n >= big.n * 0.15) keep[c.id] = c; });
        for (i = 0; i < skinMask.length; i++) if (keep[cc.lab[i]]) { skinMask[i] = 1; skinN++; }
      }
      var skinFrac = skinN / skinMask.length;
      skinMask = fillHoles(skinMask, qw, qh, skinN * CFG.maxHole);
      var roi = { x: 0, y: 0, w: W0, h: H0 }, roiFound = skinFrac >= 0.06;
      if (roiFound) {
        var bx0 = qw, by0 = qh, bx1 = 0, by1 = 0;
        for (y = 0; y < qh; y++) for (x = 0; x < qw; x++) if (skinMask[y * qw + x]) {
          if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
        }
        var padX = (bx1 - bx0) * 0.06 + 2, padY = (by1 - by0) * 0.06 + 2;
        bx0 = Math.max(0, bx0 - padX); by0 = Math.max(0, by0 - padY);
        bx1 = Math.min(qw - 1, bx1 + padX); by1 = Math.min(qh - 1, by1 + padY);
        roi = { x: Math.round(bx0 / qs), y: Math.round(by0 / qs), w: Math.round((bx1 - bx0 + 1) / qs), h: Math.round((by1 - by0 + 1) / qs) };
        roi.w = Math.min(roi.w, W0 - roi.x); roi.h = Math.min(roi.h, H0 - roi.y);
      }
      // kanvas masker untuk halaman teknis
      var cm = mkCanvas(qw, qh), xm = cm.getContext('2d'), md = xm.createImageData(qw, qh);
      for (i = 0; i < skinMask.length; i++) {
        var on = skinMask[i];
        md.data[i * 4] = on ? dq[i * 4] : 18; md.data[i * 4 + 1] = on ? dq[i * 4 + 1] : 24; md.data[i * 4 + 2] = on ? dq[i * 4 + 2] : 38; md.data[i * 4 + 3] = 255;
      }
      xm.putImageData(md, 0, 0);
      if (roiFound) {
        xm.strokeStyle = '#22d3ee'; xm.lineWidth = 2;
        xm.strokeRect(roi.x * qs, roi.y * qs, roi.w * qs, roi.h * qs);
      }
      stages.mask = cm;

      // ---- 3. Normalisasi skala & intensitas
      prog(18, 'Menormalkan ukuran & warna');
      var sc = CFG.longSide / Math.max(roi.w, roi.h);
      if (Math.min(roi.w, roi.h) * sc < CFG.minSide) sc = CFG.minSide / Math.min(roi.w, roi.h);
      var NW = Math.max(CFG.minSide, Math.round(roi.w * sc)), NH = Math.max(CFG.minSide, Math.round(roi.h * sc));
      var cn = mkCanvas(NW, NH), xn = cn.getContext('2d', { willReadFrequently: true });
      xn.imageSmoothingQuality = 'high';
      xn.drawImage(c0, roi.x, roi.y, roi.w, roi.h, 0, 0, NW, NH);
      stages.roi = cn;
      var dn = px(xn, NW, NH), inp = new Float32Array(NW * NH * 3);
      for (i = 0; i < NW * NH; i++) {
        inp[i * 3] = dn[i * 4] / 127.5 - 1; inp[i * 3 + 1] = dn[i * 4 + 1] / 127.5 - 1; inp[i * 3 + 2] = dn[i * 4 + 2] / 127.5 - 1;
      }

      // ---- 4. Ekstraksi fitur CNN (dijalankan bertahap agar UI tetap responsif)
      return new Promise(function (resolve, reject) {
        var ops = spec.ops, env = { img: { h: NH, w: NW, c: 3, data: inp } }, k = 0;
        var t0 = Date.now();
        function step() {
          try {
            var until = Date.now() + 40;
            while (k < ops.length && Date.now() < until) {
              runOp(model, env, ops[k]); k++;
              prog(20 + Math.round(65 * k / ops.length), 'Mengekstrak fitur (CNN)');
            }
            if (k < ops.length) return setTimeout(step, 0);
            resolve(finish(model, env, { W0: W0, H0: H0, NW: NW, NH: NH, roi: roi, roiFound: roiFound, qs: qs, qw: qw, qh: qh,
              skinMask: skinMask, skinFrac: skinFrac, bright: bright, sharp: sharp, stages: stages, cn: cn, dn: dn, T: T,
              ms: Date.now() - t0 }, prog));
          } catch (e) { reject(e); }
        }
        setTimeout(step, 0);
      });
    });
  }

  function finish(model, env, S, prog) {
    prog(90, 'Menghitung peta ulkus');
    var spec = model.spec, F = env[spec.feature], T = S.T, i, x, y;
    var cs = cellScores(model, F), fh = cs.h, fw = cs.w, z = cs.z;
    // masker kulit di grid fitur
    var cellSkin = new Float32Array(fh * fw);
    for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
      // pusat sel -> koordinat ROI -> koordinat masker kecil
      var ox = S.roi.x + (x + 0.5) / fw * S.roi.w, oy = S.roi.y + (y + 0.5) / fh * S.roi.h;
      var mx = Math.min(S.qw - 1, Math.floor(ox * S.qs)), my = Math.min(S.qh - 1, Math.floor(oy * S.qs));
      cellSkin[y * fw + x] = S.roiFound ? S.skinMask[my * S.qw + mx] : 1;
    }
    // jendela geser 7x7 sel (= patch 224 px), langkah 1 sel (32 px) -> probabilitas per patch
    var win = Math.min(7, fh, fw), wh = fh - win + 1, ww = fw - win + 1;
    var wp = new Float32Array(wh * ww), best = 0, bi = 0, probOutside = 0;
    for (y = 0; y < wh; y++) for (x = 0; x < ww; x++) {
      var s = 0, sk = 0;
      for (var a = 0; a < win; a++) for (var b = 0; b < win; b++) { s += z[(y + a) * fw + x + b]; sk += cellSkin[(y + a) * fw + x + b]; }
      var pr = sigmoid((s / (win * win) + cs.bias) / T);
      if (sk / (win * win) < CFG.minFoot) {      // hanya latar -> tidak ikut menentukan hasil
        if (pr > probOutside) probOutside = pr;  // dicatat agar bisa diperiksa saat evaluasi
        pr = 0;
      }
      wp[y * ww + x] = pr;
      if (pr > best) { best = pr; bi = y * ww + x; }
    }
    // peta per sel (CAM) -> probabilitas lokal
    var heat = new Float32Array(fh * fw);
    for (i = 0; i < heat.length; i++) heat[i] = sigmoid((z[i] + cs.bias) / T) * (cellSkin[i] ? 1 : 0.35);
    var topProbs = Array.prototype.slice.call(wp).sort(function (p1, p2) { return p2 - p1; }).slice(0, 10);
    var score = topProbs[Math.min(Math.max(1, CFG.minWindows), topProbs.length) - 1];
    var isUlcer = score >= CFG.thrUlcer;
    var isUncertain = !isUlcer && score >= CFG.thr;

    // area lesi: sel panas yang juga berada di jendela positif
    var cover = new Uint8Array(fh * fw);
    for (y = 0; y < wh; y++) for (x = 0; x < ww; x++) if (wp[y * ww + x] >= CFG.thr)
      for (a = 0; a < win; a++) for (b = 0; b < win; b++) cover[(y + a) * fw + x + b] = 1;
    var lesion = new Uint8Array(fh * fw);
    for (i = 0; i < lesion.length; i++) lesion[i] = isUlcer && cover[i] && heat[i] >= CFG.cellThr ? 1 : 0;
    if (isUlcer) {   // pastikan minimal sel paling panas pada jendela terbaik ikut ditandai
      var by = Math.floor(bi / ww), bx = bi % ww, hb = -1, hi = 0;
      for (a = 0; a < win; a++) for (b = 0; b < win; b++) { var q = (by + a) * fw + bx + b; if (heat[q] > hb) { hb = heat[q]; hi = q; } }
      lesion[hi] = 1;
    }
    // ---- 5. Fitur warna jaringan (model RYB) -> piksel luka sesungguhnya di dalam area CNN
    prog(95, 'Menilai jaringan luka');
    var footPx = 0, NW = S.NW, NH = S.NH, dn = S.dn, nC = fh * fw;
    var cellN = new Float32Array(nC), cM = new Float32Array(nC), cK = new Float32Array(nC), cH = new Float32Array(nC);
    for (y = 0; y < NH; y += 2) for (x = 0; x < NW; x += 2) {
      var cx = Math.min(fw - 1, Math.floor(x / NW * fw)), cy = Math.min(fh - 1, Math.floor(y / NH * fh)), ci = cy * fw + cx;
      var o = (y * NW + x) * 4, R = dn[o], G = dn[o + 1], B = dn[o + 2], tt = tissueOf(R, G, B);
      if (isSkin(R, G, B) || (lesion[ci] && tt !== 'lain')) footPx++;
      cellN[ci]++;
      if (tt === 'merah') cM[ci]++; else if (tt === 'kuning') cK[ci]++; else if (tt === 'hitam' && cellSkin[ci] > 0.3) cH[ci]++;
    }
    // sel lesi yang hampir tanpa piksel berwarna luka (tepi kaki / bayangan) dibuang dari penanda
    if (isUlcer) {
      var keepAny = false;
      for (i = 0; i < nC; i++) {
        if (!lesion[i]) continue;
        if (cellN[i] && (cM[i] + cK[i] + cH[i]) / cellN[i] < CFG.minWoundInCell) lesion[i] = 0; else keepAny = true;
      }
      if (!keepAny) lesion[hi] = 1;
    }
    // buang bercak kecil palsu: simpan lesi terbesar + lesi lain yang >= 2 sel dan >= 25% lesi terbesar
    var cc2 = components(lesion, fw, fh), big2 = 0, keepId = {};
    cc2.comps.forEach(function (c) { if (c.n > big2) big2 = c.n; });
    cc2.comps.forEach(function (c) { if (c.n === big2 || (c.n >= 2 && c.n >= 0.25 * big2)) keepId[c.id] = 1; });
    for (i = 0; i < nC; i++) if (lesion[i] && !keepId[cc2.lab[i]]) lesion[i] = 0;
    var comps = cc2.comps.filter(function (c) { return keepId[c.id]; }).sort(function (p1, p2) { return p2.n - p1.n; });
    // luas & komposisi dihitung dari piksel berwarna luka di dalam lesi final
    var tissue = { merah: 0, kuning: 0, hitam: 0 }, woundPx = 0;
    for (i = 0; i < nC; i++) if (lesion[i]) { tissue.merah += cM[i]; tissue.kuning += cK[i]; tissue.hitam += cH[i]; }
    woundPx = tissue.merah + tissue.kuning + tissue.hitam;
    var tissuePct = {};
    Object.keys(tissue).forEach(function (kk) { tissuePct[kk] = woundPx ? tissue[kk] / woundPx : 0; });
    var areaFrac = footPx ? woundPx / footPx : 0;
    var lesCells = 0;
    for (i = 0; i < lesion.length; i++) lesCells += lesion[i];

    // ---- 6. Keputusan & tingkat keparahan
    var severity = 'normal', reasons = [];
    if (isUlcer) {
      severity = 'biasa';
      if (areaFrac >= CFG.severe.area) reasons.push('area luka luas (±' + Math.round(areaFrac * 100) + '% permukaan kaki di foto)');
      if (tissuePct.hitam >= CFG.severe.black && areaFrac >= 0.01) reasons.push('ada jaringan gelap/hitam (kemungkinan jaringan mati)');
      if (comps.length >= CFG.severe.multiN && areaFrac >= CFG.severe.multiArea) reasons.push('lebih dari satu area luka');
      if (reasons.length) severity = 'parah';
    }
    var confidence = isUlcer ? score : 1 - score;
    // peluang di zona abu-abu -> jangan dipaksa menjadi normal maupun ulkus
    if (isUncertain) { severity = 'tidak_jelas'; confidence = 0; }
    // kaki/kulit tidak terdeteksi -> jangan memaksakan kesimpulan
    if (!S.roiFound) { severity = 'tidak_jelas'; isUlcer = false; isUncertain = false; reasons = []; confidence = 0; comps = []; lesCells = 0; areaFrac = 0; }

    // kualitas foto
    var quality = [];
    if (S.bright < 55) quality.push('Foto terlalu gelap');
    if (S.bright > 225) quality.push('Foto terlalu terang');
    if (S.sharp < 25) quality.push('Foto tampak buram');
    if (!S.roiFound) quality.push('Kaki/kulit kurang terlihat jelas');
    if (isUncertain) quality.push('Ada area yang meragukan. Periksa kaki langsung, lalu foto ulang lebih dekat');

    // ---- kanvas hasil: heatmap & penanda
    var stages = S.stages;
    stages.heat = drawHeat(S.cn, heat, fw, fh, null);
    stages.windows = drawWindows(S.cn, wp, ww, wh, win, fw, fh);
    stages.features = drawFeatures(F);
    var boxes = comps.slice(0, 4).map(function (c) {
      return { x: c.x0 / fw, y: c.y0 / fh, w: (c.x1 - c.x0 + 1) / fw, h: (c.y1 - c.y0 + 1) / fh, n: c.n };
    });
    stages.final = drawFinal(S.cn, heat, lesion, fw, fh, boxes, isUlcer);

    prog(100, 'Selesai');
    return {
      isUlcer: isUlcer, severity: severity, confidence: confidence, prob: score, reasons: reasons,
      isUncertain: isUncertain, topProbs: topProbs, probOutside: probOutside,
      areaFrac: areaFrac, lesions: comps.length, boxes: boxes, tissue: tissuePct, quality: quality,
      skinFrac: S.skinFrac, brightness: S.bright, sharpness: S.sharp, roi: S.roi, roiFound: S.roiFound,
      size: { w: S.W0, h: S.H0, nw: NW, nh: NH }, grid: { w: fw, h: fh, win: win, windows: wp.length },
      windowsPositive: Array.prototype.filter.call(wp, function (v) { return v >= CFG.thr; }).length,
      ms: S.ms, temperature: T, stages: stages, model: { params: spec.params, trained: spec.trained }
    };
  }

  function heatColor(v) {   // 0..1 -> biru-kuning-merah
    var r, g, b;
    if (v < 0.5) { r = 30 + v * 2 * 225; g = 80 + v * 2 * 175; b = 200 - v * 2 * 150; }
    else { r = 255; g = 255 - (v - 0.5) * 2 * 215; b = 50 - (v - 0.5) * 2 * 30; }
    return [r | 0, g | 0, b | 0];
  }

  function upsample(grid, gw, gh, W, H) {   // bilinear, pusat sel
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
      var col = heatColor(up[i]), a = 0.55;
      d.data[i * 4] = d.data[i * 4] * (1 - a) + col[0] * a;
      d.data[i * 4 + 1] = d.data[i * 4 + 1] * (1 - a) + col[1] * a;
      d.data[i * 4 + 2] = d.data[i * 4 + 2] * (1 - a) + col[2] * a;
    }
    x.putImageData(d, 0, 0);
    return c;
  }

  function drawWindows(base, wp, ww, wh, win, fw, fh) {
    var c = scaled(base, 640), x = c.getContext('2d'), cw = c.width / fw, ch = c.height / fh;
    x.fillStyle = 'rgba(15,23,42,.35)'; x.fillRect(0, 0, c.width, c.height);
    for (var y = 0; y < wh; y++) for (var i = 0; i < ww; i++) {
      var p = wp[y * ww + i];
      if (p < CFG.thr) continue;
      x.fillStyle = 'rgba(239,68,68,' + (0.04 + 0.12 * p).toFixed(3) + ')';
      x.fillRect(i * cw, y * ch, win * cw, win * ch);
    }
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 1;
    for (i = 0; i <= fw; i++) { x.beginPath(); x.moveTo(i * cw, 0); x.lineTo(i * cw, c.height); x.stroke(); }
    for (y = 0; y <= fh; y++) { x.beginPath(); x.moveTo(0, y * ch); x.lineTo(c.width, y * ch); x.stroke(); }
    return c;
  }

  function drawFeatures(F) {   // rata-rata aktivasi kanal -> peta abu
    var c = mkCanvas(F.w, F.h), x = c.getContext('2d'), d = x.createImageData(F.w, F.h), mx = 1e-6, m = new Float32Array(F.w * F.h);
    for (var p = 0; p < m.length; p++) { var s = 0; for (var k = 0; k < F.c; k++) s += F.data[p * F.c + k]; m[p] = s / F.c; if (m[p] > mx) mx = m[p]; }
    for (p = 0; p < m.length; p++) {
      var v = m[p] / mx, col = [Math.round(20 + 200 * v), Math.round(30 + 190 * v), Math.round(60 + 160 * v)];
      d.data[p * 4] = col[0]; d.data[p * 4 + 1] = col[1]; d.data[p * 4 + 2] = col[2]; d.data[p * 4 + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    return c;
  }

  function drawFinal(base, heat, lesion, gw, gh, boxes, isUlcer) {
    var c = scaled(base, 900), x = c.getContext('2d', { willReadFrequently: true });
    if (isUlcer) {
      var d = x.getImageData(0, 0, c.width, c.height), up = upsample(heat, gw, gh, c.width, c.height);
      var lm = new Float32Array(lesion.length); for (var i = 0; i < lm.length; i++) lm[i] = lesion[i];
      var ul = upsample(lm, gw, gh, c.width, c.height);
      for (i = 0; i < up.length; i++) {
        var a = Math.max(0, Math.min(1, (ul[i] - 0.25) * 1.6)) * Math.min(1, up[i] * 1.2) * 0.5;
        if (a <= 0) continue;
        d.data[i * 4] = d.data[i * 4] * (1 - a) + 239 * a;
        d.data[i * 4 + 1] = d.data[i * 4 + 1] * (1 - a) + 68 * a;
        d.data[i * 4 + 2] = d.data[i * 4 + 2] * (1 - a) + 68 * a;
      }
      x.putImageData(d, 0, 0);
      var lw = Math.max(3, Math.round(c.width / 180));
      boxes.forEach(function (b, k) {
        var x0 = Math.max(lw, b.x * c.width - lw), y0 = Math.max(lw, b.y * c.height - lw);
        var x1 = Math.min(c.width - lw, (b.x + b.w) * c.width + lw), y1 = Math.min(c.height - lw, (b.y + b.h) * c.height + lw);
        x.lineWidth = lw; x.strokeStyle = '#fff'; x.setLineDash([]);
        roundRect(x, x0, y0, x1 - x0, y1 - y0, 10); x.stroke();
        x.strokeStyle = '#dc2626'; x.lineWidth = lw * 0.7; x.setLineDash([lw * 3, lw * 2]);
        roundRect(x, x0, y0, x1 - x0, y1 - y0, 10); x.stroke();
        x.setLineDash([]);
        var r = Math.max(13, c.width / 40), cx = Math.min(c.width - r - 2, Math.max(r + 2, x0)), cy = Math.min(c.height - r - 2, Math.max(r + 2, y0));
        x.fillStyle = '#dc2626'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
        x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
        x.fillStyle = '#fff'; x.font = 'bold ' + Math.round(r * 1.1) + 'px system-ui, sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(k + 1), cx, cy + 1);
      });
    }
    return c;
  }

  function roundRect(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }

  var api = {
    loadModel: loadModel, analyze: analyze, CFG: CFG,
    _internal: { applyInfer: applyInfer, CFG: CFG, runTrunk: runTrunk, classifyPatch: classifyPatch, cellScores: cellScores, b64ToF32: b64ToF32, isSkin: isSkin, tissueOf: tissueOf }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CekUlkus = api;
})(typeof window !== 'undefined' ? window : globalThis);
