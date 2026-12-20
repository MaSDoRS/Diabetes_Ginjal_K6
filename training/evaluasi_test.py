"""Tahap C - pilih model dari VAL, kunci keputusan, lalu nilai SEKALI di TEST (+ model lama pada foto yang sama).

  python training/evaluasi_test.py --pilih     # hanya membaca hasil val -> out_foto/keputusan.json
  python training/evaluasi_test.py --test      # butuh keputusan.json; menilai test sekali -> out_foto/hasil_test.json

Test di sini = split test hasil siapkan_foto.py (dibagi ulang per kelompok). TestSet lama tidak disentuh.
Praproses pakai ukuran PERSIS seperti ulkus.js (tanpa pembulatan 32).
Model lama dinilai dengan aturan aplikasi lama: sisi panjang 896, T 1,45, jendela berkulit < 20% dikali 0,5,
ulkus jika skor >= 0,5.
"""
import argparse, csv, json, math, os, sys, time
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import siapkan_foto as F

OUTD = HERE / "out_foto"
RUNS = ["mil_448", "gap_448"]


def wilson(k, n, z=1.96):
    if n == 0:
        return [float("nan")] * 2
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(max(0, c - h), 3), round(min(1, c + h), 3)]


def ringkas(y, pos, label):
    """pos: True = dinyatakan positif (ulkus atau ragu, tergantung definisi)."""
    y = np.asarray(y); pos = np.asarray(pos)
    tp = int((pos & (y == 1)).sum()); fn = int((~pos & (y == 1)).sum())
    tn = int((~pos & (y == 0)).sum()); fp = int((pos & (y == 0)).sum())
    return dict(definisi=label, n=len(y), tp=tp, tn=tn, fp=fp, fn=fn,
                sensitivitas=round(tp / max(1, tp + fn), 3), ik95_sens=wilson(tp, tp + fn),
                spesifisitas=round(tn / max(1, tn + fp), 3), ik95_spes=wilson(tn, tn + fp))


def pilih():
    cand = {}
    for r in RUNS:
        p = OUTD / r / "hasil_val.json"
        if not p.exists():
            sys.exit(f"Belum ada {p}")
        h = json.load(open(p))
        # kriteria (val saja): spesifisitas pada ambang yang menjaga sensitivitas >= 95%, lalu AUC
        cand[r] = dict(spes_val_pada_sens95=h["val_thr"]["spec"], sens_val=h["val_thr"]["sens"], auc_val=h["auc_val"],
                       temperature=h["temperature"], thr=h["thr"], thrUlcer=h["thrUlcer"],
                       ragu_val=h["val_ragu"], epoch=h["epoch_terbaik"])
    best = max(cand, key=lambda r: (cand[r]["spes_val_pada_sens95"], cand[r]["auc_val"]))
    out = dict(dikunci=time.strftime("%Y-%m-%d %H:%M"), dipilih=best, kandidat=cand,
               aturan="dipilih dari val: spesifisitas tertinggi pada sensitivitas >= 95%, seri -> AUC")
    json.dump(out, open(OUTD / "keputusan.json", "w"), indent=1)
    print(json.dumps(out, indent=1))


def test(split="test", run_paksa=None, nama="hasil_test"):
    import tensorflow as tf, keras
    from keras import layers
    import train as T0
    import train_foto as TF_
    if run_paksa:     # uji coba jalur kode di val dengan model sembarang (bukan penilaian)
        run = run_paksa; h = json.load(open(OUTD / run / "hasil_val.json"))
        c = dict(temperature=h["temperature"], thr=h["thr"], thrUlcer=h["thrUlcer"])
    else:
        kp = json.load(open(OUTD / "keputusan.json"))
        if (OUTD / f"{nama}.json").exists():
            sys.exit("Test sudah pernah dinilai (hasil_test.json ada). Tidak diulang.")
        run = kp["dipilih"]; c = kp["kandidat"][run]
    RD = OUTD / run
    mode = "gap" if run.startswith("gap") else "mil"

    data = json.load(open(OUTD / "data.json"))["data"]
    by = defaultdict(list)
    for it in data:
        if it["split"] == split:
            by[it["src"]].append(it)
    srcs = sorted(by); items = [sorted(by[s], key=lambda r: r["path"])[0] for s in srcs]
    y = np.array([it["label"] for it in items]); seen = np.array([it["lama_berlabel"] for it in items])
    print("test: foto asal", len(items), "| ulcer", int(y.sum()), "| pernah dilihat model lama", int(seen.sum()))

    def head_from(w, b):
        h = layers.Conv2D(1, 1); h.build((None, None, None, 256)); h.set_weights([w.reshape(1, 1, -1, 1), np.array([b], np.float32)])
        return h

    def run_model(trunk, head, samples, score_fn):
        out = np.zeros(len(samples)); g = defaultdict(list)
        for i, s in enumerate(samples):
            g[s[0].shape].append(i)
        for idx in g.values():
            for k in range(0, len(idx), 8):
                part = idx[k:k + 8]; rep = part if len(part) > 1 else part * 2
                x = np.stack([samples[i][0] for i in rep]).astype(np.float32) / 127.5 - 1.0
                z = head(trunk(tf.constant(x), training=False)).numpy()[..., 0]
                for j, i in enumerate(part):
                    out[i] = score_fn(z[j], samples[i][1])
        return out

    def windows(z, cell):
        k = 7; H, W = z.shape
        zw = np.array([[z[a:a + k, b:b + k].mean() for b in range(W - k + 1)] for a in range(H - k + 1)])
        sw = np.array([[cell[a:a + k, b:b + k].mean() for b in range(W - k + 1)] for a in range(H - k + 1)])
        return zw, sw

    # ---- model baru (terkunci)
    t0 = time.time()
    with Pool(8) as pool:
        s_new = pool.map(F.prepare_job, [(it["path"], it["label"], int(run.split("_")[1]) if not run_paksa else 448, False, 0, False) for it in items])
        s_old = pool.map(F.prepare_job, [(it["path"], it["label"], 896, False, 0, False) for it in items])
    trunk = T0.build_trunk(); trunk.load_weights(RD / "trunk.weights.h5")
    head = head_from(np.load(RD / "head_w.npy").reshape(-1), float(np.load(RD / "head_b.npy")[0]))
    T = c["temperature"]

    def new_score(z, cell):
        if mode == "gap":
            return 1 / (1 + np.exp(-z.mean() / T))
        zw, sw = windows(z, cell)
        valid = sw >= TF_.MIN_FOOT
        if not valid.any():
            valid[:] = True
        return float((1 / (1 + np.exp(-zw / T)))[valid].max())

    p_new = run_model(trunk, head, s_new, new_score)
    print(f"model baru selesai {time.time() - t0:.0f}s")

    # ---- model lama (aturan aplikasi lama)
    old = keras.models.load_model(T0.OUT / "ulkus_final.keras", compile=False)
    W, b = old.get_layer("fc").get_weights()
    oh = head_from(W[:, 1] - W[:, 0], float(b[1] - b[0]))
    T_old = json.load(open(HERE.parent / "cadangan" / "sebelum_foto_utuh_2026-12-17" / "assets" / "model" / "ulkus-model.json"))["temperature"]

    def old_score(z, cell):
        zw, sw = windows(z, cell)
        p = 1 / (1 + np.exp(-zw / T_old))
        p = np.where(sw < 0.2, p * 0.5, p)
        return float(p.max())

    p_old = run_model(old.get_layer("trunk"), oh, s_old, old_score)
    print(f"model lama selesai {time.time() - t0:.0f}s")

    thr, thrU = c["thr"], c["thrUlcer"]
    ulkus_new = p_new >= thrU; ragu_new = (p_new >= thr) & ~ulkus_new; ulkus_old = p_old >= 0.5
    hasil = dict(dinilai=time.strftime("%Y-%m-%d %H:%M"), model_baru=run, ambang=dict(thr=thr, thrUlcer=thrU),
                 n=len(y), ulcer=int(y.sum()), normal=int((y == 0).sum()))
    for sub, m in (("semua", np.ones(len(y), bool)), ("belum_dilihat_model_lama", ~seen)):
        hasil[sub] = dict(
            n=int(m.sum()),
            baru_ragu_dihitung_positif=ringkas(y[m], (ulkus_new | ragu_new)[m], "ulkus atau ragu = positif"),
            baru_hanya_ulkus=ringkas(y[m], ulkus_new[m], "hanya 'ulkus' = positif"),
            baru_ragu=dict(normal=int((ragu_new & (y == 0))[m].sum()), ulcer=int((ragu_new & (y == 1))[m].sum())),
            lama=ringkas(y[m], ulkus_old[m], "model lama, skor >= 0,5"))
    json.dump(hasil, open(OUTD / f"{nama}.json", "w"), indent=1)
    with open(OUTD / f"{nama}_per_foto.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["foto", "label", "pernah_dilihat_model_lama", "p_baru", "hasil_baru", "p_lama", "hasil_lama"])
        for it, yy, pn, po, sn in zip(items, y, p_new, p_old, seen):
            hb = "ulkus" if pn >= thrU else "ragu" if pn >= thr else "normal"
            w.writerow([it["path"], "ulcer" if yy else "normal", int(sn), round(pn, 4), hb, round(po, 4), "ulkus" if po >= 0.5 else "normal"])
    print(json.dumps(hasil, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--pilih", action="store_true"); ap.add_argument("--test", action="store_true"); ap.add_argument("--coba-val", default=None)
    a = ap.parse_args()
    if a.pilih:
        pilih()
    elif a.coba_val:
        test("val", a.coba_val, "coba_val")
    elif a.test:
        test()
    else:
        ap.print_help()
