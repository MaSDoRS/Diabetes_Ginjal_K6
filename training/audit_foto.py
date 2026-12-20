"""Tahap A - audit dataset test.v1i.folder (tanpa training).

Keluaran di training/audit_foto/:
  audit.json            ringkasan angka
  bocor.csv             pasangan gambar lintas split / lintas dataset yang mirip
  contoh_<kelas>.jpg    lembar 40 foto acak per kelas (dari train) untuk diperiksa manusia
  contoh_val_<kelas>.jpg

TestSet lama HANYA di-hash/di-embed untuk cek kebocoran; isinya tidak ditampilkan.
Subfolder test/ hanya dihitung & dicek kebocorannya, tidak dipakai untuk apa pun lagi.
"""
import functools, csv, hashlib, json, random, re, sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
NEW = ROOT / "test.v1i.folder"
OLD = ROOT / "dataset ulkus" / "DFU"
TESTSET = ROOT.parent / "TestSet"
OUT = ROOT / "training" / "audit_foto"; OUT.mkdir(parents=True, exist_ok=True)
EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"}
SEED = 7
print = functools.partial(print, flush=True)


def dhash_img(im):
    px = np.asarray(im.convert("L").resize((9, 8), Image.BILINEAR), dtype=np.int16)
    bits = (px[:, :-1] > px[:, 1:]).flatten()
    return int("".join("1" if b else "0" for b in bits), 2)


def emb_img(im, n=32):
    """Vektor abu-abu 32x32 ternormalisasi (tahan resize/stretch, blur & noise ringan)."""
    g = im.convert("L").filter(ImageFilter.MedianFilter(3)).resize((n, n), Image.BILINEAR)
    v = np.asarray(g, dtype=np.float32).flatten()
    v -= v.mean(); v /= (np.linalg.norm(v) + 1e-6)
    return v


def variants(im):
    """Flip H/V + rotasi kecil: augmentasi yang dipakai Roboflow."""
    out = []
    for f in (lambda x: x, ImageOps.mirror, ImageOps.flip, lambda x: ImageOps.flip(ImageOps.mirror(x))):
        b = f(im)
        for r in (-15, -10, -5, 0, 5, 10, 15):
            out.append(b.rotate(r, resample=Image.BILINEAR) if r else b)
    return out


def ham(a, b):
    return bin(a ^ b).count("1")


# ------------------------------------------------------------------ 1. hitung
rows, rusak = [], []
for split_dir in sorted(p for p in NEW.iterdir() if p.is_dir()):
    for cls_dir in sorted(p for p in split_dir.iterdir() if p.is_dir()):
        for p in sorted(cls_dir.iterdir()):
            if p.suffix.lower() not in EXT:
                continue
            try:
                with Image.open(p) as t:
                    t.verify()
                im = Image.open(p); im.load(); full = im.size; im = im.convert("RGB").resize((160, 160), Image.BILINEAR)
            except Exception as e:
                rusak.append(f"{p.relative_to(NEW)}: {e}"); continue
            m = re.match(r"(.+?)\.rf\.[0-9a-f]+$", p.stem)
            rows.append(dict(path=p, split=split_dir.name.lower(), cls=cls_dir.name.lower(),
                             src=m.group(1) if m else p.stem, size=full,
                             md5=hashlib.md5(p.read_bytes()).hexdigest(), im=im))
print("gambar terbaca:", len(rows), "| rusak:", len(rusak))

count = Counter((r["split"], r["cls"]) for r in rows)
sizes = Counter(r["size"] for r in rows)
src_key = lambda r: f'{r["cls"]}/{r["src"]}'
src_per = defaultdict(set)
for r in rows:
    src_per[(r["split"], r["cls"])].add(r["src"])
copies = Counter((r["split"], src_key(r)) for r in rows)

# ------------------------------------------------------------------ 2. hash & embedding
for r in rows:
    r["dh"] = dhash_img(r["im"])
    r["dh_flip"] = [dhash_img(v) for v in (ImageOps.mirror(r["im"]), ImageOps.flip(r["im"]),
                                           ImageOps.flip(ImageOps.mirror(r["im"])))]
    r["emb"] = emb_img(r["im"])
E = np.stack([r["emb"] for r in rows])

# kalibrasi ambang: salinan augmentasi dari foto asal yang sama (train) vs foto asal berbeda
rng = np.random.default_rng(SEED)
tr = [i for i, r in enumerate(rows) if r["split"] == "train"]
grp = defaultdict(list)
for i in tr:
    grp[src_key(rows[i])].append(i)
same, diff = [], []
for g in grp.values():
    for a in range(len(g)):
        for b in range(a + 1, len(g)):
            same.append(float(E[g[a]] @ E[g[b]]))
idx = np.array(tr)
for _ in range(20000):
    a, b = rng.choice(idx, 2, replace=False)
    if src_key(rows[a]) != src_key(rows[b]):
        diff.append(float(E[a] @ E[b]))
same, diff = np.array(same), np.array(diff)
print("kemiripan salinan sama-asal: median %.3f p5 %.3f | beda-asal: median %.3f p99.9 %.3f"
      % (np.median(same), np.percentile(same, 5), np.median(diff), np.percentile(diff, 99.9)))


for r in rows:   # embedding semua varian (28 per gambar), dihitung sekali
    r["qv"] = np.stack([emb_img(v) for v in variants(r["im"])])
print("varian selesai", flush=True)


def best_match(q_idx, ref_E, chunk=200):
    """Untuk tiap gambar kueri (indeks rows): skor kemiripan tertinggi terhadap ref (maks atas varian)."""
    best_s, best_j = [], []
    for k in range(0, len(q_idx), chunk):
        part = q_idx[k:k + chunk]
        Q = np.concatenate([rows[i]["qv"] for i in part])
        S = (Q @ ref_E.T).reshape(len(part), 28, -1).max(1)
        best_s += list(S.max(1)); best_j += list(S.argmax(1))
    return np.array(best_s), np.array(best_j)


THR = 0.90   # dipastikan lagi dari distribusi di atas (dicetak ke audit.json)
leak_rows = []

# ---- 3/4a. lintas split di dataset baru: val/test vs train, test vs val
by_split = {s: [i for i, r in enumerate(rows) if r["split"] == s] for s in ("train", "valid", "test")}
md5_split = defaultdict(set)
for r in rows:
    md5_split[r["md5"]].add(r["split"])
lintas = {}
for qs, rs in (("valid", "train"), ("test", "train"), ("test", "valid")):
    q, ref = by_split[qs], by_split[rs]
    s, j = best_match(q, E[ref])
    dh_hit = [min(ham(d, rows[t]["dh"]) for d in [rows[i]["dh"]] + rows[i]["dh_flip"] for t in ref) for i in q]
    nama_sama = {src_key(rows[i]) for i in q} & {src_key(rows[t]) for t in ref}
    hit = [(i, ref[jj], float(ss), dd) for i, jj, ss, dd in zip(q, j, s, dh_hit) if ss >= THR or dd <= 4]
    src_hit = {src_key(rows[i]) for i, *_ in hit}
    lintas[f"{qs}_vs_{rs}"] = dict(
        gambar_kueri=len(q), gambar_mirip=len(hit),
        foto_asal_kueri=len({src_key(rows[i]) for i in q}), foto_asal_mirip=len(src_hit),
        nama_asal_sama=len(nama_sama),
        md5_identik=sum(1 for i in q if rs in md5_split[rows[i]["md5"]]),
        label_beda=sum(1 for i, t, *_ in hit if rows[i]["cls"] != rows[t]["cls"]))
    for i, t, ss, dd in hit:
        leak_rows.append([f"{qs}_vs_{rs}", str(rows[i]["path"].relative_to(NEW)),
                          str(rows[t]["path"].relative_to(NEW)), round(ss, 3), dd])
    print(qs, "vs", rs, lintas[f"{qs}_vs_{rs}"])

# label bertentangan di dalam train: foto asal sama di Normal & Ulcer
train_rep = {}
for i in tr:
    train_rep.setdefault(src_key(rows[i]), i)
reps = list(train_rep.values())
R = E[reps]
S = R @ R.T; np.fill_diagonal(S, -1)
konflik = []
for a in range(len(reps)):
    for b in np.nonzero(S[a] >= THR)[0]:
        if b > a and rows[reps[a]]["cls"] != rows[reps[b]]["cls"]:
            konflik.append([str(rows[reps[a]]["path"].relative_to(NEW)), str(rows[reps[b]]["path"].relative_to(NEW)),
                            round(float(S[a, b]), 3)])
dup_asal = int(sum(1 for a in range(len(reps)) for b in np.nonzero(S[a] >= THR)[0] if b > a))
print("train: pasangan foto-asal berbeda nama tapi mirip:", dup_asal, "| beda label:", len(konflik))
for k in konflik:
    leak_rows.append(["train_konflik_label", k[0], k[1], k[2], ""])


# ---- 4b. dataset lama (foto utuh) & TestSet lama
def scan_ext(folder, sub=None):
    res = []
    base = folder / sub if sub else folder
    if not base.exists():
        return res
    for p in sorted(base.rglob("*")):
        if p.suffix.lower() in EXT:
            try:
                im = Image.open(p); im.load(); im = im.convert("RGB").resize((160, 160), Image.BILINEAR)
                res.append((p, hashlib.md5(p.read_bytes()).hexdigest(), dhash_img(im), emb_img(im)))
            except Exception:
                pass
    return res


all_idx = list(range(len(rows)))
ext = {}
for name, items, show in (("dataset_lama_foto_utuh", scan_ext(OLD, "Original Images") + scan_ext(OLD, "Transfer-Learning images"), True),
                          ("TestSet_lama", scan_ext(TESTSET), False)):
    if not items:
        ext[name] = "tidak ada"; continue
    refE = np.stack([x[3] for x in items]); md5s = {x[1] for x in items}
    s, j = best_match(all_idx, refE)
    hit = [(i, int(jj), float(ss)) for i, (ss, jj) in enumerate(zip(s, j)) if ss >= THR or rows[i]["md5"] in md5s]
    per = Counter(rows[i]["split"] for i, *_ in hit)
    ext[name] = dict(gambar_ref=len(items), gambar_baru_mirip=len(hit), per_split=dict(per),
                     foto_asal_mirip=len({(rows[i]["split"], src_key(rows[i])) for i, *_ in hit}))
    for i, jj, ss in hit:
        ref = str(items[jj][0].relative_to(OLD)) if show else "(TestSet, disembunyikan)"
        leak_rows.append([name, str(rows[i]["path"].relative_to(NEW)), ref, round(ss, 3), ""])
    print(name, ext[name])

with open(OUT / "bocor.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["jenis", "gambar_dataset_baru", "pasangan", "kemiripan", "jarak_dhash"]); w.writerows(leak_rows)


# ------------------------------------------------------------------ 6. lembar contoh
def sheet(items, path, title, n=40, cols=8, t=150):
    random.Random(SEED).shuffle(items); items = items[:n]
    rows_n = (len(items) + cols - 1) // cols
    canvas = Image.new("RGB", (cols * t, rows_n * (t + 16) + 24), "white"); d = ImageDraw.Draw(canvas)
    d.text((6, 5), title, fill="black")
    for k, r in enumerate(items):
        x, y = (k % cols) * t, 24 + (k // cols) * (t + 16)
        canvas.paste(Image.open(r["path"]).convert("RGB").resize((t - 4, t - 4)), (x + 2, y))
        d.text((x + 3, y + t - 3), f'{k + 1}. {r["src"]}', fill="black")
    canvas.save(path, quality=88)


for c in ("normal", "ulcer"):
    one = {}
    for r in rows:
        if r["split"] == "train" and r["cls"] == c:
            one.setdefault(r["src"], r)      # satu salinan per foto asal
    sheet(list(one.values()), OUT / f"contoh_{c}.jpg", f"train/{c}: 40 foto asal acak (1 salinan per foto asal)")
    sheet([r for r in rows if r["split"] == "valid" and r["cls"] == c], OUT / f"contoh_val_{c}.jpg", f"valid/{c}: 40 acak")


# ------------------------------------------------------------------ 7. bias sumber (hanya train, grup per foto asal)
def skin(a):
    r, g, b = [a[..., i].astype(np.float32) for i in range(3)]
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    return (luma > 40) & (cr >= 133) & (cr <= 185) & (cb >= 72) & (cb <= 135)


def feats(im):
    a = np.asarray(im)
    hsv = np.asarray(im.convert("HSV")).astype(np.float32)
    g = a.mean(2)
    lap = np.abs(4 * g[1:-1, 1:-1] - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:])
    sk = skin(a)
    ring = np.ones((160, 160), bool); ring[20:-20, 20:-20] = False
    bg = ~sk

    def stat(mask):
        if mask.sum() < 30:
            return [0] * 10
        px = a[mask].astype(np.float32); hv = hsv[mask]
        return list(px.mean(0)) + list(px.std(0)) + [hv[:, 1].mean(), hv[:, 2].mean(),
                                                     (px.min(1) > 220).mean(), (px.max(1) < 35).mean()]
    glob = [g.mean(), g.std(), hsv[..., 1].mean(), lap.mean(), sk.mean(), (a.min(2) > 220).mean()]
    return glob, stat(ring), stat(bg)


from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestClassifier

F = [feats(rows[i]["im"]) for i in tr]
y = np.array([1 if rows[i]["cls"] == "ulcer" else 0 for i in tr])
groups = np.array([src_key(rows[i]) for i in tr])
bias = {}
for name, k in (("statistik_global", 0), ("cincin_tepi_saja", 1), ("latar_non_kulit_saja", 2)):
    X = np.array([f[k] for f in F], dtype=np.float32)
    oof = np.zeros(len(y))
    for trn, tst in StratifiedGroupKFold(5, shuffle=True, random_state=SEED).split(X, y, groups):
        m = RandomForestClassifier(300, min_samples_leaf=5, random_state=SEED, n_jobs=-1).fit(X[trn], y[trn])
        oof[tst] = m.predict_proba(X[tst])[:, 1]
    bias[name] = round(float(roc_auc_score(y, oof)), 3)
G = np.array([f[0] for f in F])
desc = {c: {k: round(float(G[y == lab][:, n].mean()), 3) for n, k in enumerate(
    ["kecerahan", "kontras", "saturasi", "ketajaman", "porsi_kulit", "porsi_putih"])} for c, lab in (("normal", 0), ("ulcer", 1))}
print("bias (AUC, grup per foto asal):", bias); print(desc)

json.dump(dict(
    jumlah={f"{s}/{c}": n for (s, c), n in sorted(count.items())},
    foto_asal={f"{s}/{c}": len(v) for (s, c), v in sorted(src_per.items())},
    salinan_per_foto_asal={s: dict(Counter(n for (sp, _), n in copies.items() if sp == s)) for s in ("train", "valid", "test")},
    ukuran=[[f"{w}x{h}", n] for (w, h), n in sizes.most_common(5)],
    rusak=rusak,
    kalibrasi=dict(ambang=THR, sama_asal_median=round(float(np.median(same)), 3), sama_asal_p5=round(float(np.percentile(same, 5)), 3),
                   beda_asal_median=round(float(np.median(diff)), 3), beda_asal_p999=round(float(np.percentile(diff, 99.9)), 3),
                   beda_asal_di_atas_ambang=round(float((diff >= THR).mean()), 5)),
    lintas_split=lintas, train_foto_asal_kembar=dup_asal, train_konflik_label=len(konflik),
    dataset_lain=ext, bias_auc=bias, rata2_per_kelas=desc), open(OUT / "audit.json", "w"), indent=1)
print("selesai ->", OUT)
