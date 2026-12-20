"""Tahap B - latih model ulkus dari FOTO KAKI UTUH berlabel per foto (dataset test.v1i.folder).

Jalankan dulu: python training/siapkan_foto.py   (-> training/out_foto/data.json)
Lalu        : python training/train_foto.py [--mode mil|gap] [--long 448] [--epochs 40] [--init pretext|patch|none] [--quick]

Mode:
  mil (opsi B, utama) : skor foto = jendela 7x7 sel (= 224 px) tertinggi, persis cara ulkus.js menilai.
                        z_sel = F . w ; p_jendela = sigmoid(mean7x7(z) + b) ; skor = max jendela berkulit >= 10%.
  gap (opsi A, pembanding): skor foto = sigmoid(mean seluruh sel(z) + b).

Data: hanya split train untuk melatih; val untuk memilih epoch, suhu (T), ambang & zona ragu.
      split test dan TestSet lama TIDAK disentuh skrip ini.
Init: pretext (bawaan) = bobot pra-latih rotasi tanpa label. "patch" = model patch lama; TIDAK disarankan
      karena semua foto ulcer val/test pernah dilihat model lama (bocor).
Keluaran: training/out_foto/<run>/ (log, model keras, metrik val, ulkus-model.json/.bin, parity)
          Tidak menimpa assets/model/ - itu dilakukan terpisah setelah perbandingan Tahap C.
"""
import argparse, json, os, random, sys, time
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import siapkan_foto as F                      # praproses tanpa TensorFlow (aman untuk multiprocessing)

ap = argparse.ArgumentParser()
ap.add_argument("--mode", default="mil", choices=["mil", "gap"])
ap.add_argument("--long", type=int, default=448)
ap.add_argument("--epochs", type=int, default=40)
ap.add_argument("--batch", type=int, default=8)
ap.add_argument("--lr", type=float, default=1e-3)
ap.add_argument("--init", default="pretext", choices=["pretext", "patch", "none"])
ap.add_argument("--quick", action="store_true")
ap.add_argument("--workers", type=int, default=8)
ap.add_argument("--run", default=None)
ARGS = ap.parse_args() if __name__ == "__main__" else ap.parse_args([])

SEED = 42
MIN_FOOT = 0.10
WIN = 7
OUTD = HERE / "out_foto"


def log(*a, path=None):
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write(msg + "\n")


# ----------------------------------------------------------------- model
def build(mode):
    import tensorflow as tf, keras
    from keras import layers
    import train as T0                                    # pakai ulang arsitektur & ekspor lama
    trunk = T0.build_trunk()
    head = layers.Conv2D(1, 1, name="fc_cell")             # z_sel + b (sama dengan F.(w1-w0) + (b1-b0))
    return trunk, head


def window_logits(zmap, cell):
    """zmap (B,h,w,1) sudah termasuk bias; cell (B,h,w,1) masker kaki. -> logit jendela & masker valid."""
    import tensorflow as tf
    # sisi terpendek >= 224 px -> grid >= 7 sel, jadi jendela selalu 7x7 (sama dengan ulkus.js)
    zw = tf.nn.avg_pool2d(zmap, WIN, 1, "VALID")
    sw = tf.nn.avg_pool2d(cell, WIN, 1, "VALID")
    return zw[..., 0], sw[..., 0] >= MIN_FOOT


def photo_logit(zmap, cell, mode):
    import tensorflow as tf
    if mode == "gap":
        return tf.reduce_mean(zmap, axis=[1, 2, 3])
    zw, valid = window_logits(zmap, cell)
    anyv = tf.reduce_any(valid, axis=[1, 2], keepdims=True)
    valid = tf.logical_or(valid, tf.logical_not(anyv))      # tak ada jendela berkulit -> semua jendela dihitung
    zw = tf.where(valid, zw, -1e4)
    return tf.reduce_max(zw, axis=[1, 2])


# ----------------------------------------------------------------- data
def load_data():
    d = json.load(open(OUTD / "data.json"))["data"]
    by = defaultdict(lambda: defaultdict(list))
    for it in d:
        by[it["split"]][it["src"]].append(it)
    for sp in by:
        for s in by[sp]:
            by[sp][s].sort(key=lambda r: r["path"])
    return by


def buckets(samples, bs, rng):
    g = defaultdict(list)
    for s in samples:
        g[s[0].shape[:2]].append(s)
    batches = []
    for v in g.values():
        rng.shuffle(v)
        batches += [v[i:i + bs] for i in range(0, len(v), bs)]
    rng.shuffle(batches)
    return batches


def eval_set(by_split, L, pool, exact=False):
    """Satu salinan per foto asal (salinan pertama), tanpa augmentasi.
    exact=False: sisi dibulatkan ke kelipatan 32 (cepat; dipakai saat training).
    exact=True : ukuran persis seperti ulkus.js (lambat di CPU; untuk evaluasi akhir)."""
    srcs = sorted(by_split)
    jobs = [(by_split[s][0]["path"], by_split[s][0]["label"], L, False, 0, not exact) for s in srcs]
    return srcs, pool.map(F.prepare_job, jobs, chunksize=4)


def predict(trunk, head, samples, mode, bs=8):
    """Skor logit per foto. Foto dikelompokkan per ukuran & diproses per batch: di CPU, batch berisi 1 foto
    ~60x lebih lambat (konvolusi dilasi), jadi batch selalu >= 2 (foto tunggal digandakan)."""
    import tensorflow as tf
    out = np.zeros(len(samples))
    g = defaultdict(list)
    for i, s in enumerate(samples):
        g[s[0].shape].append(i)
    for idx in g.values():
        for k in range(0, len(idx), bs):
            part = idx[k:k + bs]; rep = part if len(part) > 1 else part * 2
            x = np.stack([samples[i][0] for i in rep]).astype(np.float32) / 127.5 - 1.0
            c = np.stack([samples[i][1] for i in rep])[..., None]
            lg = photo_logit(head(trunk(tf.constant(x), training=False)), tf.constant(c), mode).numpy()
            out[part] = lg[:len(part)]
    return out


# ----------------------------------------------------------------- metrik
def auc(y, p):
    o = np.argsort(-p); ys = y[o]; P = ys.sum(); N = len(ys) - P
    if P == 0 or N == 0:
        return float("nan")
    tpr = np.r_[0, np.cumsum(ys) / P]; fpr = np.r_[0, np.cumsum(1 - ys) / N]
    return float(np.trapezoid(tpr, fpr))


def fit_T(logit, y):
    best, bt = 1e9, 1.0
    for T in np.arange(0.5, 6.01, 0.05):
        p = np.clip(1 / (1 + np.exp(-logit / T)), 1e-7, 1 - 1e-7)
        nll = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
        if nll < best:
            best, bt = nll, float(T)
    return bt


def conf(y, p, thr):
    pr = p >= thr
    tp = int((pr & (y == 1)).sum()); tn = int((~pr & (y == 0)).sum())
    fp = int((pr & (y == 0)).sum()); fn = int((~pr & (y == 1)).sum())
    return dict(thr=round(float(thr), 4), tp=tp, tn=tn, fp=fp, fn=fn,
                sens=tp / max(1, tp + fn), spec=tn / max(1, tn + fp))


def pick_thresholds(y, p, target=0.95):
    """thr (batas bawah zona ragu) = ambang tertinggi dgn sensitivitas >= target (ragu dihitung positif);
    thrUlcer = ambang terendah dgn spesifisitas >= 0,95 (minimal thr)."""
    cand = np.unique(np.r_[p, 0.5])
    ok = [t for t in cand if conf(y, p, t)["sens"] >= target]
    thr = float(max(ok)) if ok else float(cand.min())
    thr = min(thr, 0.5)
    okU = [t for t in cand if conf(y, p, t)["spec"] >= 0.95 and t >= thr]
    thrU = float(min(okU)) if okU else max(thr, 0.85)
    return thr, max(thr, thrU)


# ----------------------------------------------------------------- latih
def main():
    import tensorflow as tf, keras
    import train as T0
    random.seed(SEED); np.random.seed(SEED); tf.random.set_seed(SEED)
    run = ARGS.run or f"{ARGS.mode}_{ARGS.long}" + ("_quick" if ARGS.quick else "")
    RD = OUTD / run; RD.mkdir(parents=True, exist_ok=True)
    LOG = RD / "train.log"; open(LOG, "w").close()
    L = lambda *a: log(*a, path=LOG)
    L("Argumen:", vars(ARGS), "| TF", tf.__version__)

    by = load_data()
    tr_src = sorted(by["train"]); va_src = sorted(by["val"])
    rng = random.Random(SEED)
    if ARGS.quick:      # uji cepat: sebagian kecil foto, seimbang
        pick = lambda srcs, n: [s for c in ("normal", "ulcer") for s in
                                rng.sample([s for s in srcs if by_cls(s) == c], n)]
        by_cls = lambda s: s.split("/")[1]
        tr_src = pick(tr_src, 40); va_src = pick(va_src, 12)
        by["val"] = {s: by["val"][s] for s in va_src}
    epochs = 2 if ARGS.quick else ARGS.epochs
    ytr = np.array([by["train"][s][0]["label"] for s in tr_src])
    cw = {c: len(ytr) / (2.0 * max(1, (ytr == c).sum())) for c in (0, 1)}
    L(f"Foto asal train {len(tr_src)} (ulcer {int(ytr.sum())}) | val {len(va_src)} | epoch {epochs} | bobot kelas {cw}")

    trunk, head = build(ARGS.mode)
    _ = head(trunk(tf.zeros((1, 224, 224, 3))))
    if ARGS.init == "pretext":
        trunk.load_weights(T0.OUT / "pretext.weights.h5"); L("Init: pra-latih rotasi (tanpa label)")
    elif ARGS.init == "patch":
        old = keras.models.load_model(T0.OUT / "ulkus_final.keras", compile=False)
        trunk.set_weights(old.get_layer("trunk").get_weights())
        W, b = old.get_layer("fc").get_weights()
        head.set_weights([(W[:, 1] - W[:, 0]).reshape(1, 1, -1, 1), np.array([b[1] - b[0]])])
        L("Init: model patch lama  (PERINGATAN: foto ulcer val/test pernah dilihat model ini)")
    steps = epochs * int(np.ceil(len(tr_src) / ARGS.batch * 1.3))
    opt = keras.optimizers.AdamW(keras.optimizers.schedules.CosineDecay(ARGS.lr, steps, alpha=0.02), weight_decay=1e-4)
    params = trunk.trainable_variables + head.trainable_variables

    # bentuk statis per ukuran: graf dinamis gagal pada konvolusi dilasi bila grid ganjil (mis. 544 px -> 17 sel)
    @tf.function(reduce_retracing=False)
    def step(x, c, y, w):
        with tf.GradientTape() as tape:
            z = head(trunk(x, training=True))
            lg = photo_logit(z, c, ARGS.mode)
            loss = tf.reduce_mean(w * tf.nn.sigmoid_cross_entropy_with_logits(y, lg))
        g = tape.gradient(loss, params)
        opt.apply_gradients(zip(g, params))
        return loss

    pool = Pool(ARGS.workers)
    va_names, va_samples = eval_set(by["val"], ARGS.long, pool)
    yva = np.array([s[2] for s in va_samples])
    hist, best, best_ep = [], -1, -1
    t_all = time.time()
    for ep in range(epochs):
        t0 = time.time()
        jobs = [(rng.choice(by["train"][s])["path"], by["train"][s][0]["label"], ARGS.long, True, rng.randrange(1 << 30))
                for s in tr_src]
        samples = pool.map(F.prepare_job, jobs, chunksize=4)
        t_data = time.time() - t0
        losses = []
        for bt in buckets(samples, ARGS.batch, rng):
            x = np.stack([b[0] for b in bt]).astype(np.float32) / 127.5 - 1.0
            c = np.stack([b[1] for b in bt])[..., None]
            y = np.array([b[2] for b in bt], np.float32)
            w = np.array([cw[int(v)] for v in y], np.float32)
            losses.append(float(step(tf.constant(x), tf.constant(c), tf.constant(y), tf.constant(w))))
        t_train = time.time() - t0 - t_data
        lv = predict(trunk, head, va_samples, ARGS.mode)
        pv = 1 / (1 + np.exp(-lv))
        a = auc(yva, pv); nll = float(-np.mean(yva * np.log(np.clip(pv, 1e-7, 1)) + (1 - yva) * np.log(np.clip(1 - pv, 1e-7, 1))))
        h = dict(epoch=ep + 1, loss=float(np.mean(losses)), val_auc=a, val_nll=nll, val_acc=float(((pv >= 0.5) == yva).mean()),
                 detik_data=round(t_data, 1), detik_latih=round(t_train, 1), detik_val=round(time.time() - t0 - t_data - t_train, 1))
        hist.append(h)
        score = a - 0.01 * nll                    # pilih epoch: AUC val tertinggi (seri -> NLL lebih kecil)
        if score > best:
            best, best_ep = score, ep + 1
            trunk.save_weights(RD / "trunk.weights.h5"); np.save(RD / "head_w.npy", head.get_weights()[0]); np.save(RD / "head_b.npy", head.get_weights()[1])
        L(f"epoch {ep + 1}/{epochs} loss {h['loss']:.4f} | val AUC {a:.3f} NLL {nll:.3f} acc {h['val_acc']:.3f} "
          f"| data {t_data:.0f}s latih {t_train:.0f}s val {h['detik_val']}s")
    pool.close()

    # ---- model terbaik -> suhu, ambang, zona ragu (semuanya dari val)
    trunk.load_weights(RD / "trunk.weights.h5"); head.set_weights([np.load(RD / "head_w.npy"), np.load(RD / "head_b.npy")])
    lv = predict(trunk, head, va_samples, ARGS.mode)
    T = fit_T(lv, yva); pv = 1 / (1 + np.exp(-lv / T))
    thr, thrU = pick_thresholds(yva, pv)
    res = dict(run=run, args=vars(ARGS), epoch_terbaik=best_ep, temperature=T, auc_val=auc(yva, pv),
               thr=thr, thrUlcer=thrU, val_thr=conf(yva, pv, thr), val_thrUlcer=conf(yva, pv, thrU),
               val_ragu=int(((pv >= thr) & (pv < thrU)).sum()), val_n=len(yva), history=hist,
               durasi_menit=round((time.time() - t_all) / 60, 2),
               detik_per_epoch=round(float(np.mean([h["detik_data"] + h["detik_latih"] + h["detik_val"] for h in hist])), 1))
    json.dump(dict(res, val_pred=[[n, int(t), round(float(p), 4)] for n, t, p in zip(va_names, yva, pv)]),
              open(RD / "hasil_val.json", "w"), indent=1)
    L("VAL:", {k: res[k] for k in ("epoch_terbaik", "temperature", "auc_val", "thr", "thrUlcer", "val_thr", "val_thrUlcer", "val_ragu")})

    # ---- ekspor format browser (sama dengan model lama) + parity satu foto utuh
    class _FC:   # fc 2 kelas: logit normal = 0, logit ulkus = z  ->  w1-w0 = w, b1-b0 = b
        def __init__(self, w, b):
            self.weights = [tf.constant(np.stack([np.zeros_like(w), w], 1)), tf.constant(np.array([0.0, b], np.float32))]
    w, b = head.get_weights(); fc = _FC(w.reshape(-1).astype(np.float32), float(b[0]))
    holder = type("M", (), {"get_layer": lambda self, n: fc})()
    meta = dict(trained=time.strftime("%Y-%m-%d"), params=int(trunk.count_params() + head.count_params()),
                source="foto utuh test.v1i.folder", mode=ARGS.mode,
                infer=dict(longSide=ARGS.long, thr=round(thr, 4), thrUlcer=round(thrU, 4), minWindows=1, minFoot=MIN_FOOT))
    n = T0.export(holder, trunk, T, RD / "ulkus-model.json", RD / "ulkus-model.bin", meta)
    L("Ekspor:", n, "float32 ->", RD)

    arr, cell, _ = va_samples[int(np.argmax(pv))]       # foto val dgn skor tertinggi
    x = arr[None].astype(np.float32) / 127.5 - 1.0
    z = head(trunk(tf.constant(x), training=False)).numpy()[0, ..., 0]
    np.save(RD / "parity_foto_x.npy", arr); np.save(RD / "parity_foto_z.npy", z.astype(np.float32))
    np.save(RD / "parity_foto_cell.npy", cell.astype(np.float32))
    L(f"Parity: foto {arr.shape[1]}x{arr.shape[0]} -> grid {z.shape[1]}x{z.shape[0]}")
    L(f"SELESAI {res['durasi_menit']} menit, rata2 {res['detik_per_epoch']} s/epoch")


if __name__ == "__main__":
    main()
