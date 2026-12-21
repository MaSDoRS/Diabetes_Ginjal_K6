"""CekKaki.my.id — training model deteksi ulkus kaki diabetik (DFU) dari foto.

Metode mengikuti 3 paper rujukan:
  * Alzubaidi et al. 2020 (Transfer Learning medis): pra-latih di gambar SATU DOMAIN
    (folder "Transfer-Learning images", tanpa label) lalu fine-tune ke patch berlabel.
    Pra-latih dilakukan secara self-supervised (tebak rotasi 0/90/180/270°).
  * Alzubaidi et al. 2022 (hybrid DCNN): blok konvolusi PARALEL (1x1, 3x3, 5x5, 3x3-dilasi)
    + koneksi RESIDUAL + Global Average Pooling.
  * DFU_QUTNet 2020: patch 224x224, augmentasi rotasi/flip/kecerahan/kontras,
    evaluasi precision / recall / F1.

Pencegahan kebocoran data:
  * Gambar yang identik/mirip dengan TestSet (lihat cek_duplikat.py) DIKELUARKAN.
  * Duplikat dibuang & near-duplicate dikelompokkan -> StratifiedGroupKFold (tidak ada
    gambar kembar terpisah di train dan validasi).
  * TestSet tidak pernah dibaca isinya untuk training.

Keluaran:
  assets/model/ulkus-model.json + ulkus-model.bin   (bobot untuk inferensi di browser)
  assets/model/metrics.json                          (angka validasi untuk halaman teknis)
  training/out/*                                     (log, model keras)
"""
import json, os, sys, time, random, hashlib
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import numpy as np
from PIL import Image, ImageOps
import tensorflow as tf
import keras
from keras import layers
from sklearn.model_selection import StratifiedGroupKFold

SEED = 42
random.seed(SEED); np.random.seed(SEED); tf.random.set_seed(SEED)

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / "dataset ulkus" / "DFU"
OUT = ROOT / "training" / "out"; OUT.mkdir(parents=True, exist_ok=True)
MODEL_DIR = ROOT / "assets" / "model"; MODEL_DIR.mkdir(parents=True, exist_ok=True)
EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"}
S = 224

QUICK = "--quick" in sys.argv          # uji cepat pipeline
FOLDS = 5
EP_PRE = 4 if QUICK else 35
EP_FT = 3 if QUICK else 35
BATCH = 32


def log(*a):
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    with open(OUT / "train.log", "a", encoding="utf-8") as f:
        f.write(msg + "\n")


# ----------------------------------------------------------------- data
def load_rgb(p, size=None, short=None):
    im = Image.open(p)
    im = ImageOps.exif_transpose(im)
    if im.mode in ("P", "LA", "RGBA"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        bg.alpha_composite(im); im = bg
    im = im.convert("RGB")
    if size:
        im = im.resize((size, size), Image.BICUBIC)
    elif short:
        w, h = im.size; r = short / min(w, h)
        im = im.resize((max(short, round(w * r)), max(short, round(h * r))), Image.BICUBIC)
    return np.asarray(im, dtype=np.uint8)


def dhash(arr):
    im = Image.fromarray(arr).convert("L").resize((9, 8), Image.BILINEAR)
    a = np.asarray(im, dtype=np.int16)
    bits = (a[:, :-1] > a[:, 1:]).flatten()
    return int("".join("1" if b else "0" for b in bits), 2)


dup = json.load(open(OUT / "duplikat.json"))
LEAK = set(x.replace("\\", "/") for x in dup["bocor_ke_testset"]) | set(dup["bocor_ke_testset"])
PETA = json.load(open(OUT / "peta_patch.json")) if (OUT / "peta_patch.json").exists() else {}
N_NEG_PER_IMG = 4
N_PER_HEALTHY = 8                       # jumlah crop dari tiap foto kaki sehat utuh
FOTO_UTUH = ROOT / "foto_utuh" / "train"  # opsional: sehat/ dan mirip_ulkus/, nama file P01_xxx.jpg
LABEL_SALAH = ROOT / "training" / "label_salah"  # salin crop berlabel keliru dari out/salah_oof ke sini


def files(sub):
    return [p for p in sorted((DS / sub).rglob("*")) if p.suffix.lower() in EXT]


def rel(p):
    return str(p.relative_to(DS))


def sample_id(name):
    """ID pendek & stabil untuk satu sampel (dipakai di nama file out/salah_oof)."""
    return hashlib.md5(name.replace("\\", "/").encode("utf-8")).hexdigest()[:12]


def load_excluded_ids():
    """ID sampel yang labelnya sudah dinyatakan keliru oleh pemeriksa manusia."""
    if not LABEL_SALAH.exists():
        return set()
    return {p.stem.split("_")[-1] for p in LABEL_SALAH.rglob("*") if p.suffix.lower() in EXT}


def load_patches():
    excluded = load_excluded_ids()
    X, y, hashes, md5s, names = [], [], [], set(), []
    stat = {"total": 0, "bocor_testset": 0, "duplikat": 0}
    for label, sub in ((0, "Patches/Normal(Healthy skin)"), (1, "Patches/Abnormal(Ulcer)")):
        for p in files(sub):
            stat["total"] += 1
            if rel(p) in LEAK:
                stat["bocor_testset"] += 1; continue
            m = hashlib.md5(p.read_bytes()).hexdigest()
            if m in md5s:
                stat["duplikat"] += 1; continue
            md5s.add(m)
            if sample_id(rel(p)) in excluded:
                continue
            a = load_rgb(p, size=S)
            X.append(a); y.append(label); hashes.append(dhash(a)); names.append(rel(p).replace("\\", "/"))
    stat["patch_unik"] = len(X)
    stat["normal_patch"] = int(sum(1 for v in y if v == 0)); stat["ulkus_patch"] = int(sum(1 for v in y if v == 1))

    # ---- sampel tambahan dari foto asli (lokasi ulkus diketahui lewat petakan_patch.py)
    srcs = [PETA[n]["src"] if n in PETA else None for n in names]
    ctx, healthy = load_context(names), load_healthy()
    xs, ys, ss, kind = [c + h for c, h in zip(ctx, healthy)]
    for a, l, s, k in zip(xs, ys, ss, kind):
        if sample_id(k) in excluded:
            continue
        X.append(a); y.append(l); srcs.append(s); hashes.append(dhash(a)); names.append(k)
    for key, prefix in (("negatif_foto_asli", "neg:"), ("positif_konteks", "ctx:"), ("negatif_kaki_sehat", "sehat:")):
        stat[key] = int(sum(1 for k in names if k.startswith(prefix)))
    stat["label_dikecualikan"] = len(excluded)
    X = np.stack(X); y = np.array(y)

    # ---- kelompok: foto asal yang sama ATAU near-duplicate (dHash <= 3) -> union-find
    n = len(hashes); parent = list(range(n))
    def f(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    H = np.array(hashes, dtype=np.uint64)
    for i in range(n):
        x = np.bitwise_xor(H[i + 1:], H[i])
        d = np.array([bin(int(v)).count("1") for v in x]) if len(x) else np.array([])
        for j in np.nonzero(d <= 3)[0]:
            parent[f(i)] = f(i + 1 + j)
    first = {}
    for i, s in enumerate(srcs):
        if s is None:
            continue
        if s in first:
            parent[f(i)] = f(first[s])
        else:
            first[s] = i
    groups = np.array([f(i) for i in range(n)])
    stat["patch_dipetakan"] = int(sum(1 for s in srcs[:stat["patch_unik"]] if s))
    stat["foto_asal"] = len(first)
    stat["grup_unik"] = int(len(set(groups)))
    stat["dipakai"] = int(n)
    stat["normal"] = int((y == 0).sum()); stat["ulkus"] = int((y == 1).sum())
    return X, y, groups, stat, names


def _iou_any(b, boxes):
    for c in boxes:
        ix = max(0, min(b[2], c[2]) - max(b[0], c[0])); iy = max(0, min(b[3], c[3]) - max(b[1], c[1]))
        if ix * iy > 0:
            return True
    return False


def load_context(names):
    """Dari foto asli yang lokasi ulkusnya diketahui:
       - negatif: crop di luar semua kotak ulkus (+ margin) -> latar, tepi kaki, jari, kulit sehat;
       - positif berkonteks: kotak ulkus diperbesar 1,5x dan 2-3,5x (ulkus tampak kecil, mirip foto utuh).
       Skala negatif dibuat selebar skala positif supaya model tidak menebak dari jarak foto.
       Foto asli yang mirip TestSet dilewati."""
    rng = random.Random(SEED)
    by_src = {}
    for n in names:
        if n in PETA and "Abnormal" in n:
            by_src.setdefault(PETA[n]["src"], []).append(PETA[n]["box"])
    X, Y, S_, K = [], [], [], []
    for src, boxes in sorted(by_src.items()):
        if src.replace("\\", "/") in LEAK:
            continue
        try:   # tanpa exif_transpose: koordinat peta dihitung pada piksel mentah
            im = Image.open(DS / src).convert("RGB")
        except Exception:
            continue
        W, H = im.size
        side = int(np.median([max(b[2] - b[0], b[3] - b[1]) for b in boxes]))
        side = max(64, min(side, min(W, H)))
        # margin di sekitar ulkus agar negatif tidak menyentuh tepi luka
        grow = [[b[0] - side * .25, b[1] - side * .25, b[2] + side * .25, b[3] + side * .25] for b in boxes]
        got, tries = 0, 0
        while got < N_NEG_PER_IMG and tries < 200:
            tries += 1
            s = int(side * rng.uniform(0.9, 3.0)); s = min(s, W, H)
            x0 = rng.randint(0, W - s); y0 = rng.randint(0, H - s)
            if _iou_any([x0, y0, x0 + s, y0 + s], grow):
                continue
            X.append(np.asarray(im.crop((x0, y0, x0 + s, y0 + s)).resize((S, S), Image.BICUBIC), dtype=np.uint8))
            Y.append(0); S_.append(src); K.append(f"neg:{src}:{x0},{y0},{s}"); got += 1
        for b in boxes[:2]:
            cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; box_side = max(b[2] - b[0], b[3] - b[1])
            previous = 0
            for factor in (1.5, rng.uniform(2.0, 3.5)):
                s = min(int(box_side * factor), W, H)
                if s < previous * 1.15:     # foto terlalu sempit: crop kedua hampir sama -> lewati
                    continue
                previous = s
                x0 = int(min(max(0, cx - s / 2), W - s)); y0 = int(min(max(0, cy - s / 2), H - s))
                X.append(np.asarray(im.crop((x0, y0, x0 + s, y0 + s)).resize((S, S), Image.BICUBIC), dtype=np.uint8))
                Y.append(1); S_.append(src); K.append(f"ctx:{src}:{x0},{y0},{s}")
    return X, Y, S_, K


def skin_fraction(arr):
    """Proporsi piksel kulit, aturan sama dengan isSkin() di ulkus.js."""
    r, g, b = [arr[..., i].astype(np.float32) for i in range(3)]
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    return float(((luma > 40) & (cr >= 133) & (cr <= 185) & (cb >= 72) & (cb <= 135)).mean())


def load_healthy():
    """Crop negatif dari foto kaki tanpa ulkus (sehat, kalus, lecet) pada skala yang sama dengan inferensi:
       jendela 224 px pada sisi panjang 896 px = 1/4 sisi panjang foto."""
    rng = random.Random(SEED + 1)
    X, Y, S_, K = [], [], [], []
    for sub in ("sehat", "mirip_ulkus"):
        folder = FOTO_UTUH / sub
        if not folder.exists():
            continue
        for p in sorted(q for q in folder.rglob("*") if q.suffix.lower() in EXT):
            try:
                arr = load_rgb(p)
            except Exception as err:
                log("Lewati", p.name, "-", err); continue
            H, W, _ = arr.shape
            patient = f"{p.stem.split('_')[0]}"      # P01_kiri.jpg -> P01, satu pasien = satu grup
            got, tries = 0, 0
            while got < N_PER_HEALTHY and tries < 200:
                tries += 1
                s = min(int(max(H, W) * rng.uniform(0.18, 0.35)), H, W)
                x0 = rng.randint(0, W - s); y0 = rng.randint(0, H - s)
                crop = arr[y0:y0 + s, x0:x0 + s]
                if skin_fraction(crop) < 0.2:
                    continue
                X.append(np.asarray(Image.fromarray(crop).resize((S, S), Image.BICUBIC), dtype=np.uint8))
                Y.append(0); S_.append("pasien:" + patient)
                K.append(f"sehat:{sub}/{p.name}:{x0},{y0},{s}"); got += 1
    return X, Y, S_, K


def save_oof_errors(X, y, prob, names):
    """Simpan semua crop yang salah ditebak untuk diperiksa manusia."""
    root = OUT / "salah_oof"
    for kind, mask in (("fp", (prob >= 0.5) & (y == 0)), ("fn", (prob < 0.5) & (y == 1))):
        folder = root / kind; folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*.jpg"):
            old.unlink()
        for i in np.nonzero(mask)[0]:
            Image.fromarray(X[i]).save(folder / f"{prob[i]:.2f}_{sample_id(names[i])}.jpg", quality=92)
    log("Crop salah tebak disimpan di", root)


def load_pretext():
    """Gambar domain-sama (luka/kaki) untuk pra-latih self-supervised."""
    out, md5s, stat = [], set(), {"total": 0, "bocor_testset": 0, "duplikat": 0, "gagal": 0}
    for p in files("Transfer-Learning images"):
        stat["total"] += 1
        if rel(p) in LEAK:
            stat["bocor_testset"] += 1; continue
        m = hashlib.md5(p.read_bytes()).hexdigest()
        if m in md5s:
            stat["duplikat"] += 1; continue
        md5s.add(m)
        try:
            a = load_rgb(p, short=256)
        except Exception:
            stat["gagal"] += 1; continue
        # 3 crop acak 224 dari tiap gambar (ditambah crop tengah)
        h, w, _ = a.shape
        crops = [a[(h - S) // 2:(h - S) // 2 + S, (w - S) // 2:(w - S) // 2 + S]]
        for _ in range(2):
            t = random.randint(0, h - S); l = random.randint(0, w - S)
            crops.append(a[t:t + S, l:l + S])
        out.extend(crops)
    stat["dipakai"] = len(md5s) - stat["gagal"]
    return np.stack(out), stat


# ----------------------------------------------------------------- arsitektur
def conv_bn(x, filters, k, name, s=1, relu=True, dw=False, dil=1):
    if dw:
        x = layers.DepthwiseConv2D(k, strides=s, padding="same", dilation_rate=dil, use_bias=False, name=name)(x)
    else:
        x = layers.Conv2D(filters, k, strides=s, padding="same", dilation_rate=dil, use_bias=False, name=name)(x)
    x = layers.BatchNormalization(momentum=0.95, name=name + "_bn")(x)
    return layers.ReLU(name=name + "_relu")(x) if relu else x


def hybrid_block(x, cin, cout, name):
    """Blok paralel + residual (terinspirasi Alzubaidi 2022 / DFU_QUTNet)."""
    m = cout // 4
    b1 = conv_bn(x, m, 1, name + "_b1")
    b2 = conv_bn(conv_bn(x, m, 1, name + "_b2a"), m, 3, name + "_b2b", dw=True)
    b3 = conv_bn(conv_bn(x, m, 1, name + "_b3a"), m, 5, name + "_b3b", dw=True)
    b4 = conv_bn(conv_bn(x, m, 1, name + "_b4a"), m, 3, name + "_b4b", dw=True, dil=2)
    c = layers.Concatenate(name=name + "_cat")([b1, b2, b3, b4])
    y = conv_bn(c, cout, 1, name + "_fuse", relu=False)
    sc = conv_bn(x, cout, 1, name + "_proj", relu=False) if cin != cout else x
    return layers.ReLU(name=name + "_out")(layers.Add(name=name + "_add")([y, sc]))


WIDTHS = [32, 64, 128, 192, 256]


def build_trunk():
    inp = keras.Input((None, None, 3), name="img")
    x = conv_bn(inp, WIDTHS[0], 3, "stem", s=2)
    x = layers.MaxPooling2D(2, name="stem_pool")(x)
    for i in range(4):
        x = hybrid_block(x, WIDTHS[i], WIDTHS[i + 1], f"blk{i + 1}")
        if i < 3:
            x = layers.MaxPooling2D(2, name=f"blk{i + 1}_pool")(x)
    return keras.Model(inp, x, name="trunk")


def build_head(trunk, n_out, name, drop=0.3):
    inp = keras.Input((S, S, 3))
    f = trunk(inp)
    g = layers.GlobalAveragePooling2D(name="gap")(f)
    g = layers.Dropout(drop)(g)
    out = layers.Dense(n_out, name="fc")(g)
    return keras.Model(inp, out, name=name)


# ----------------------------------------------------------------- augmentasi
def norm(x):
    return tf.cast(x, tf.float32) / 127.5 - 1.0


def color_aug(x):
    x = tf.image.random_brightness(x, 0.15)
    x = tf.image.random_contrast(x, 0.8, 1.2)
    x = tf.image.random_saturation(x, 0.8, 1.2)
    x = tf.image.random_hue(x, 0.03)
    return x


def aug_patch(x, y):
    x = tf.cast(x, tf.float32) / 255.0
    x = tf.image.random_flip_left_right(x)
    x = tf.image.random_flip_up_down(x)
    x = tf.image.rot90(x, tf.random.uniform([], 0, 4, tf.int32))
    # zoom acak 0.75-1.0 (crop lalu resize) -> tahan beda jarak foto
    sc = tf.random.uniform([], 0.75, 1.0)
    sz = tf.cast(sc * S, tf.int32)
    x = tf.image.random_crop(x, [sz, sz, 3])
    x = tf.image.resize(x, [S, S])
    x = color_aug(x)
    x = tf.clip_by_value(x, 0, 1) * 2.0 - 1.0
    return x, y


def aug_pretext(x):
    x = tf.cast(x, tf.float32) / 255.0
    x = tf.image.random_flip_left_right(x)
    x = color_aug(x)
    x = tf.clip_by_value(x, 0, 1) * 2.0 - 1.0
    k = tf.random.uniform([], 0, 4, tf.int32)
    return tf.image.rot90(x, k), k


def ds_train(X, y, aug, bs=BATCH):
    d = tf.data.Dataset.from_tensor_slices((X, y)).shuffle(len(X), seed=SEED, reshuffle_each_iteration=True)
    return d.map(aug, num_parallel_calls=tf.data.AUTOTUNE).batch(bs).prefetch(tf.data.AUTOTUNE)


def ds_eval(X, y, bs=64):
    return tf.data.Dataset.from_tensor_slices((X, y)).map(lambda a, b: (norm(a), b)).batch(bs)


def cosine(lr, steps):
    return keras.optimizers.schedules.CosineDecay(lr, steps, alpha=0.02, warmup_target=None)


# ----------------------------------------------------------------- tahap 1: pra-latih
def pretrain(Xp):
    trunk = build_trunk()
    m = build_head(trunk, 4, "pretext", drop=0.2)
    steps = EP_PRE * int(np.ceil(len(Xp) / BATCH))
    m.compile(keras.optimizers.AdamW(cosine(2e-3, steps), weight_decay=1e-4),
              keras.losses.SparseCategoricalCrossentropy(from_logits=True), metrics=["accuracy"])
    d = tf.data.Dataset.from_tensor_slices(Xp).shuffle(len(Xp), seed=SEED).map(
        aug_pretext, num_parallel_calls=tf.data.AUTOTUNE).batch(BATCH).prefetch(tf.data.AUTOTUNE)
    h = m.fit(d, epochs=EP_PRE, verbose=2)
    return trunk, {k: [float(v) for v in vs] for k, vs in h.history.items()}


# ----------------------------------------------------------------- tahap 2: fine-tune
def finetune(Xtr, ytr, Xva=None, yva=None, init=None, epochs=EP_FT):
    trunk = build_trunk()
    if init is not None:
        trunk.set_weights(init)
    m = build_head(trunk, 2, "ulkus")
    steps = epochs * int(np.ceil(len(Xtr) / BATCH))
    m.compile(keras.optimizers.AdamW(cosine(1e-3 if init is not None else 2e-3, steps), weight_decay=1e-4),
              keras.losses.SparseCategoricalCrossentropy(from_logits=True), metrics=["accuracy"])
    cw = {c: len(ytr) / (2.0 * max(1, (ytr == c).sum())) for c in (0, 1)}
    h = m.fit(ds_train(Xtr, ytr, aug_patch), epochs=epochs, class_weight=cw, verbose=0,
              validation_data=ds_eval(Xva, yva) if Xva is not None else None)
    return m, trunk, {k: [float(v) for v in vs] for k, vs in h.history.items()}


def metrics_from(y, p, thr=0.5):
    pred = (p >= thr).astype(int)
    tp = int(((pred == 1) & (y == 1)).sum()); tn = int(((pred == 0) & (y == 0)).sum())
    fp = int(((pred == 1) & (y == 0)).sum()); fn = int(((pred == 0) & (y == 1)).sum())
    prec = tp / max(1, tp + fp); rec = tp / max(1, tp + fn); spec = tn / max(1, tn + fp)
    f1 = 2 * prec * rec / max(1e-9, prec + rec)
    return dict(tp=tp, tn=tn, fp=fp, fn=fn, accuracy=(tp + tn) / len(y), precision=prec,
                recall=rec, specificity=spec, f1=f1)


def auc_roc(y, p):
    order = np.argsort(-p); ys = y[order]
    P = ys.sum(); N = len(ys) - P
    tpr = np.concatenate([[0], np.cumsum(ys) / P]); fpr = np.concatenate([[0], np.cumsum(1 - ys) / N])
    return float(np.trapezoid(tpr, fpr)), fpr, tpr


def softmax_p(logits, T=1.0):
    z = logits / T
    z = z - z.max(1, keepdims=True)
    e = np.exp(z)
    return (e / e.sum(1, keepdims=True))[:, 1]


def fit_temperature(logits, y):
    best, bt = 1e9, 1.0
    for T in np.arange(0.5, 4.01, 0.05):
        p = np.clip(softmax_p(logits, T), 1e-7, 1 - 1e-7)
        nll = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
        if nll < best:
            best, bt = nll, float(T)
    return bt


def ece(y, p, bins=10):
    conf = np.where(p >= 0.5, p, 1 - p); corr = ((p >= 0.5).astype(int) == y)
    e = 0.0
    for i in range(bins):
        m = (conf > 0.5 + i * 0.05) & (conf <= 0.5 + (i + 1) * 0.05 + 1e-9)
        if m.any():
            e += m.mean() * abs(corr[m].mean() - conf[m].mean())
    return float(e)


# ----------------------------------------------------------------- ekspor ke browser
def export(model, trunk, T, path_json, path_bin, meta):
    """Lipat BatchNorm ke konvolusi, simpan sebagai program op berurutan + bobot float32."""
    ops, blobs, off = [], [], [0]

    def put(arr):
        a = np.ascontiguousarray(arr, dtype=np.float32).ravel()
        o = off[0]; blobs.append(a); off[0] += a.size
        return [o, int(a.size)]

    def conv(name, src, dst, relu):
        L = trunk.get_layer(name); bn = trunk.get_layer(name + "_bn")
        g, b, mu, var = [w.numpy() for w in bn.weights]
        sc = g / np.sqrt(var + bn.epsilon); bias = b - mu * sc
        if isinstance(L, layers.DepthwiseConv2D):
            w = L.weights[0].numpy()[:, :, :, 0] * sc   # (k,k,C)
            ops.append(dict(op="dw", src=src, dst=dst, k=int(w.shape[0]), s=int(L.strides[0]),
                            dil=int(L.dilation_rate[0]), c=int(w.shape[2]), w=put(w), b=put(bias), relu=relu))
        else:
            w = L.weights[0].numpy() * sc               # (k,k,cin,cout)
            ops.append(dict(op="conv", src=src, dst=dst, k=int(w.shape[0]), s=int(L.strides[0]),
                            cin=int(w.shape[2]), cout=int(w.shape[3]), w=put(w), b=put(bias), relu=relu))

    conv("stem", "img", "stem", True)
    ops.append(dict(op="pool", src="stem", dst="x0"))
    cur = "x0"
    for i in range(4):
        n = f"blk{i + 1}"
        conv(n + "_b1", cur, n + "_b1", True)
        for br, k in (("b2", 0), ("b3", 0), ("b4", 0)):
            conv(f"{n}_{br}a", cur, f"{n}_{br}a", True)
            conv(f"{n}_{br}b", f"{n}_{br}a", f"{n}_{br}", True)
        ops.append(dict(op="concat", srcs=[n + "_b1", n + "_b2", n + "_b3", n + "_b4"], dst=n + "_cat"))
        conv(n + "_fuse", n + "_cat", n + "_fuse", False)
        sc = cur
        if WIDTHS[i] != WIDTHS[i + 1]:
            conv(n + "_proj", cur, n + "_proj", False); sc = n + "_proj"
        ops.append(dict(op="add", a=n + "_fuse", b=sc, dst=n, relu=True))
        cur = n
        if i < 3:
            ops.append(dict(op="pool", src=n, dst=n + "_p")); cur = n + "_p"
    fc = model.get_layer("fc")
    W, bfc = [w.numpy() for w in fc.weights]
    spec = dict(format="cekkaki-cnn-1", input=S, norm="x/127.5-1", stride=32, feature=cur,
                channels=int(W.shape[0]), ops=ops, fc=dict(w=put(W), b=put(bfc), out=int(W.shape[1])),
                temperature=T, classes=["normal", "ulkus"], **meta)
    allw = np.concatenate(blobs)
    allw.astype("<f4").tofile(path_bin)
    spec["weights_bytes"] = int(allw.nbytes)
    json.dump(spec, open(path_json, "w"), separators=(",", ":"))
    return allw.size


# ----------------------------------------------------------------- main
def main():
    t0 = time.time()
    open(OUT / "train.log", "w").close()
    log("TF", tf.__version__, "| Keras", keras.__version__, "| QUICK" if QUICK else "")
    prev = json.load(open(MODEL_DIR / "metrics.json")) if (MODEL_DIR / "metrics.json").exists() else None
    X, y, groups, pstat, names = load_patches()
    log("Patch:", pstat)
    Xp, tstat = load_pretext()
    log("Pra-latih:", tstat, "crop:", len(Xp))

    # ---- tahap 1: pra-latih satu domain (self-supervised rotasi)
    t = time.time()
    trunk_pre, hist_pre = pretrain(Xp)
    trunk_pre.save_weights(OUT / "pretext.weights.h5")
    init = trunk_pre.get_weights()
    log(f"Pra-latih selesai {time.time() - t:.0f}s, akurasi rotasi akhir {hist_pre['accuracy'][-1]:.3f}")

    # ---- validasi silang 5-fold (berkelompok, berstrata): pretrained vs dari nol
    skf = StratifiedGroupKFold(n_splits=FOLDS, shuffle=True, random_state=SEED)
    MODES = ("pretrained", "scratch") if "--ablation" in sys.argv else ("pretrained",)
    res = {md: {"logits": np.zeros((len(y), 2)), "folds": [], "curves": []} for md in MODES}
    for k, (tr, va) in enumerate(skf.split(X, y, groups)):
        for mode in MODES:
            t = time.time()
            m, _, h = finetune(X[tr], y[tr], X[va], y[va], init=init if mode == "pretrained" else None)
            lg = m.predict(ds_eval(X[va], y[va]), verbose=0)
            res[mode]["logits"][va] = lg
            mt = metrics_from(y[va], softmax_p(lg))
            res[mode]["folds"].append(mt); res[mode]["curves"].append(h)
            log(f"fold {k + 1}/{FOLDS} {mode:10s} F1={mt['f1']:.3f} P={mt['precision']:.3f} "
                f"R={mt['recall']:.3f} Acc={mt['accuracy']:.3f}  ({time.time() - t:.0f}s)")

    summary = {}
    for mode in res:
        lg = res[mode]["logits"]; T = fit_temperature(lg, y); p = softmax_p(lg, T)
        auc, fpr, tpr = auc_roc(y, p)
        f = res[mode]["folds"]
        summary[mode] = dict(
            oof=metrics_from(y, p), auc=auc, temperature=T, ece=ece(y, p), ece_raw=ece(y, softmax_p(lg)),
            mean={k: float(np.mean([d[k] for d in f])) for k in ("accuracy", "precision", "recall", "specificity", "f1")},
            std={k: float(np.std([d[k] for d in f])) for k in ("accuracy", "precision", "recall", "specificity", "f1")},
            folds=f,
            roc=[[round(float(a), 4), round(float(b), 4)] for a, b in zip(fpr[::max(1, len(fpr) // 60)], tpr[::max(1, len(tpr) // 60)])] + [[1.0, 1.0]],
            curve_val_acc=[float(np.mean([c["val_accuracy"][e] for c in res[mode]["curves"]])) for e in range(EP_FT)],
            curve_train_acc=[float(np.mean([c["accuracy"][e] for c in res[mode]["curves"]])) for e in range(EP_FT)],
            curve_val_loss=[float(np.mean([c["val_loss"][e] for c in res[mode]["curves"]])) for e in range(EP_FT)],
            curve_train_loss=[float(np.mean([c["loss"][e] for c in res[mode]["curves"]])) for e in range(EP_FT)],
        )
        log(mode, "OOF:", {k: round(v, 4) if isinstance(v, float) else v for k, v in summary[mode]["oof"].items()},
            "AUC", round(auc, 4), "T", T)
    best = "pretrained" if "scratch" not in summary or summary["pretrained"]["oof"]["f1"] >= summary["scratch"]["oof"]["f1"] else "scratch"
    log("Strategi terbaik:", best)
    prob_oof = softmax_p(res[best]["logits"], summary[best]["temperature"])
    pb = (prob_oof >= 0.5).astype(int)
    save_oof_errors(X, y, prob_oof, names)
    kinds = np.array([n.split(":")[0] if n.startswith(("neg:", "ctx:", "sehat:")) else "patch" for n in names])
    summary[best]["per_jenis"] = {k: dict(n=int((kinds == k).sum()), benar=int(((pb == y) & (kinds == k)).sum()))
                                  for k in ("patch", "neg", "ctx", "sehat") if (kinds == k).any()}
    log("Per jenis sampel:", summary[best]["per_jenis"])

    # ---- model final: semua patch (tanpa TestSet), inisialisasi strategi terbaik
    t = time.time()
    final, trunk, h_final = finetune(X, y, init=init if best == "pretrained" else None)
    final.save(OUT / "ulkus_final.keras")
    T = summary[best]["temperature"]
    # contoh prediksi untuk uji kesamaan JS vs Keras
    idx = np.r_[np.nonzero(y == 0)[0][:3], np.nonzero(y == 1)[0][:3]]
    ref = final.predict(norm(X[idx]), verbose=0)
    np.save(OUT / "parity_x.npy", X[idx]); np.save(OUT / "parity_logits.npy", ref)
    json.dump([names[i] for i in idx], open(OUT / "parity_names.json", "w"))
    log(f"Model final selesai {time.time() - t:.0f}s")

    params = int(final.count_params())
    metrics = dict(
        generated=time.strftime("%Y-%m-%d %H:%M"), quick=QUICK, seed=SEED, folds=FOLDS,
        epochs_pretrain=EP_PRE, epochs_finetune=EP_FT, batch=BATCH, input=S, params=params,
        dataset=dict(patch=pstat, pretrain=tstat, pretrain_crops=int(len(Xp)),
                     original_images=len(files("Original Images"))),
        pretrain=dict(final_rotation_accuracy=hist_pre["accuracy"][-1], curve=hist_pre["accuracy"]),
        best=best, cv=summary, ablation_prev=(dict(protokol="patch saja, dikelompokkan near-duplicate (run sebelumnya)", cv={k: dict(mean=v["mean"], auc=v["auc"], oof=v["oof"]) for k, v in prev["cv"].items()}) if prev and "scratch" in prev.get("cv", {}) else (prev or {}).get("ablation_prev")),
        duration_min=round((time.time() - t0) / 60, 1),
    )
    json.dump(metrics, open(MODEL_DIR / "metrics.json", "w"), indent=1)
    meta = dict(trained=time.strftime("%Y-%m-%d"), params=params)
    n = export(final, trunk, T, MODEL_DIR / "ulkus-model.json", MODEL_DIR / "ulkus-model.bin", meta)
    log("Ekspor bobot:", n, "float32")
    log(f"SELESAI dalam {(time.time() - t0) / 60:.1f} menit")


if __name__ == "__main__":
    main()
