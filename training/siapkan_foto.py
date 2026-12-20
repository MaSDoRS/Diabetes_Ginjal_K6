"""Tahap B.1 - bersihkan & bagi ulang dataset test.v1i.folder per kelompok foto.

Masukan : test.v1i.folder/{train,valid,test}/{Normal,Ulcer}
          training/audit_foto/bocor.csv  (hasil audit_foto.py: kecocokan dgn TestSet lama & dataset lama)
Keluaran: training/out_foto/data.json   daftar foto + kelompok + split baru + ROI kaki

Aturan:
- Foto asal = nama sebelum ".rf." (Roboflow membuat 10 salinan augmentasi per foto train).
- Foto asal yang mirip (kemiripan >= 0,90, termasuk versi flip/rotasi) digabung jadi satu kelompok
  (union-find) -> satu kelompok tidak pernah terbelah ke train/val/test.
- Kelompok yang mirip TestSet lama DIBUANG (TestSet tidak boleh ikut training dalam bentuk apa pun).
- Kelompok yang berisi label Normal DAN Ulcer dibuang (label bertentangan; keputusan label oleh manusia).
- Split baru ~70/15/15 berstrata & berkelompok, seed tetap. Pembagian bawaan Roboflow TIDAK dipakai.
- Ditandai juga foto asal yang pernah dipakai model lama (Original Images -> patch berlabel),
  untuk perbandingan adil model lama vs baru di Tahap C.
"""
import csv, json, random, re, sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from sklearn.model_selection import StratifiedGroupKFold

ROOT = Path(__file__).resolve().parent.parent
NEW = ROOT / "test.v1i.folder"
AUD = ROOT / "training" / "audit_foto"
OUT = ROOT / "training" / "out_foto"; OUT.mkdir(parents=True, exist_ok=True)
SEED = 42
THR = 0.90


def emb(im, n=32):
    g = im.convert("L").filter(ImageFilter.MedianFilter(3)).resize((n, n), Image.BILINEAR)
    v = np.asarray(g, dtype=np.float32).flatten(); v -= v.mean(); v /= (np.linalg.norm(v) + 1e-6)
    return v


def variants(im):
    out = []
    for f in (lambda x: x, ImageOps.mirror, ImageOps.flip, lambda x: ImageOps.flip(ImageOps.mirror(x))):
        b = f(im)
        out += [b.rotate(r, resample=Image.BILINEAR) if r else b for r in (-15, -10, -5, 0, 5, 10, 15)]
    return out


# ---------------------------------------------------------------- ROI kaki (salinan aturan ulkus.js)
def is_skin(a):
    r, g, b = [a[..., i].astype(np.float32) for i in range(3)]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    return (y > 40) & (cr >= 133) & (cr <= 185) & (cb >= 72) & (cb <= 135)


def morph(m, r, dilate):
    from scipy.ndimage import binary_dilation, binary_erosion
    st = np.ones((2 * r + 1, 2 * r + 1), bool)
    return binary_dilation(m, st) if dilate else binary_erosion(m, st, border_value=0)


def roi_of(im):
    """Sama dengan ulkus.js: versi kecil (sisi panjang 320), kulit YCbCr, closing r=2, komponen >= 15%
    terbesar, tutup lubang <= 30%, kotak + margin 6% + 2 px. Hasil: kotak dalam koordinat foto & masker."""
    from scipy.ndimage import label
    W0, H0 = im.size
    qs = min(1, 320 / max(W0, H0)); qw, qh = max(8, round(W0 * qs)), max(8, round(H0 * qs))
    a = np.asarray(im.resize((qw, qh), Image.BILINEAR))
    sm = morph(morph(is_skin(a), 2, True), 2, False)
    lab, n = label(sm)   # 4-tetangga (struktur bawaan scipy)
    mask = np.zeros_like(sm)
    if n:
        sizes = np.bincount(lab.ravel())[1:]
        keep = np.nonzero(sizes >= sizes.max() * 0.15)[0] + 1
        mask = np.isin(lab, keep)
    skin_n = int(mask.sum()); frac = skin_n / mask.size
    inv_lab, m = label(~mask)
    if m:
        for k in range(1, m + 1):
            ys, xs = np.nonzero(inv_lab == k)
            if ys.min() > 0 and xs.min() > 0 and ys.max() < qh - 1 and xs.max() < qw - 1 and len(ys) <= skin_n * 0.30:
                mask[ys, xs] = True
    found = frac >= 0.06
    box = [0, 0, W0, H0]
    if found:
        ys, xs = np.nonzero(mask)
        bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
        px_, py_ = (bx1 - bx0) * 0.06 + 2, (by1 - by0) * 0.06 + 2
        bx0 = max(0, bx0 - px_); by0 = max(0, by0 - py_); bx1 = min(qw - 1, bx1 + px_); by1 = min(qh - 1, by1 + py_)
        x, y = round(bx0 / qs), round(by0 / qs)
        box = [x, y, min(round((bx1 - bx0 + 1) / qs), W0 - x), min(round((by1 - by0 + 1) / qs), H0 - y)]
    return dict(box=box, found=bool(found), skin=round(frac, 3), qs=qs), mask


# ---------------------------------------------------------------- praproses training (meniru ulkus.js)
MIN_SIDE = 224


def grid(n):
    """Ukuran peta fitur trunk: stem stride 2 ('same' -> ceil), lalu 4x max-pool 2 (floor)."""
    n = -(-n // 2)
    for _ in range(4):
        n //= 2
    return n


def prepare(path, L, aug=False, seed=0, round32=False):
    """Foto -> (array uint8 NHxNWx3 ROI kaki, masker kulit per sel 32 px, info).
    aug=True: flip/rot90, warna, white balance, blur, ROI melebar (zoom keluar) atau gagal ROI.
    ROI tidak pernah dipersempit, jadi ulkus tidak terpotong dari foto berlabel ulkus."""
    rng = random.Random(seed)
    im = Image.open(ROOT / path).convert("RGB")
    if aug:
        if rng.random() < 0.5: im = ImageOps.mirror(im)
        if rng.random() < 0.5: im = ImageOps.flip(im)
        k = rng.randrange(4)
        if k: im = im.rotate(90 * k, expand=True)
        im = ImageEnhance.Brightness(im).enhance(rng.uniform(0.75, 1.25))
        im = ImageEnhance.Contrast(im).enhance(rng.uniform(0.8, 1.2))
        im = ImageEnhance.Color(im).enhance(rng.uniform(0.75, 1.25))
        a = np.asarray(im, dtype=np.float32) * np.array([rng.uniform(0.9, 1.1) for _ in range(3)], np.float32)
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        if rng.random() < 0.25:
            im = im.filter(ImageFilter.GaussianBlur(rng.uniform(0.3, 1.5)))
    W0, H0 = im.size
    roi, mask = roi_of(im)
    x, y, w, h = roi["box"]; found = roi["found"]
    if aug and found:
        if rng.random() < 0.15:          # ROI gagal / foto jauh -> seluruh foto
            x, y, w, h = 0, 0, W0, H0
        else:                             # zoom keluar: tambah latar di tiap sisi
            l, r_, t, b = [rng.uniform(0, 0.15) for _ in range(4)]
            x0, y0 = max(0, x - l * w), max(0, y - t * h)
            x1, y1 = min(W0, x + w + r_ * w), min(H0, y + h + b * h)
            x, y, w, h = round(x0), round(y0), round(x1 - x0), round(y1 - y0)
    sc = L / max(w, h)
    if min(w, h) * sc < MIN_SIDE:
        sc = MIN_SIDE / min(w, h)
    NW, NH = max(MIN_SIDE, round(w * sc)), max(MIN_SIDE, round(h * sc))
    if round32:
        NW, NH = max(MIN_SIDE, int(round(NW / 32)) * 32), max(MIN_SIDE, int(round(NH / 32)) * 32)
    arr = np.asarray(im.crop((x, y, x + w, y + h)).resize((NW, NH), Image.BILINEAR), dtype=np.uint8)
    fh, fw = grid(NH), grid(NW)
    if found:
        qs, qh, qw = roi["qs"], mask.shape[0], mask.shape[1]
        cy = ((y + (np.arange(fh) + 0.5) / fh * h) * qs).astype(int).clip(0, qh - 1)
        cx = ((x + (np.arange(fw) + 0.5) / fw * w) * qs).astype(int).clip(0, qw - 1)
        cell = mask[np.ix_(cy, cx)].astype(np.float32)
    else:
        cell = np.ones((fh, fw), np.float32)
    return arr, cell, dict(found=found, box=[x, y, w, h], size=[W0, H0])


def prepare_job(a):
    path, label, L, aug, seed = a[:5]
    arr, cell, _ = prepare(path, L, aug=aug, seed=seed, round32=a[5] if len(a) > 5 else aug)
    return arr, cell, label


def main():
    # ---- daftar foto
    items = []
    for p in sorted(NEW.rglob("*.jpg")):
        split, cls = p.parent.parent.name.lower(), p.parent.name.lower()
        m = re.match(r"(.+?)\.rf\.[0-9a-f]+$", p.stem)
        items.append(dict(path=str(p.relative_to(ROOT)).replace("\\", "/"), split0=split, cls=cls,
                          src=f"{split}/{cls}/{m.group(1) if m else p.stem}"))
    srcs = sorted({it["src"] for it in items}); sid = {s: i for i, s in enumerate(srcs)}
    print("foto:", len(items), "| foto asal:", len(srcs))

    # ---- embedding: semua salinan (E) + varian dari satu salinan per foto asal (Q)
    ims = {}
    for it in items:
        ims[it["path"]] = Image.open(ROOT / it["path"]).convert("RGB").resize((160, 160), Image.BILINEAR)
    E = np.stack([emb(ims[it["path"]]) for it in items]); e_src = np.array([sid[it["src"]] for it in items])
    rep = {}
    for it in items:
        rep.setdefault(it["src"], it["path"])
    sim = np.full((len(srcs), len(srcs)), -1.0, np.float32)
    for s, path in rep.items():
        Q = np.stack([emb(v) for v in variants(ims[path])])
        S = (Q @ E.T).max(0)
        np.maximum.at(sim[sid[s]], e_src, S)
    sim = np.maximum(sim, sim.T)

    # ---- union-find foto asal yang mirip
    par = list(range(len(srcs)))
    def f(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    for a, b in zip(*np.nonzero(np.triu(sim >= THR, 1))):
        par[f(a)] = f(b)
    grp = {s: f(sid[s]) for s in srcs}

    # ---- tanda dari audit: TestSet lama / dataset lama
    flag = defaultdict(set)
    for r in csv.DictReader(open(AUD / "bocor.csv", encoding="utf-8")):
        if r["jenis"] not in ("TestSet_lama", "dataset_lama_foto_utuh"):
            continue
        p = r["gambar_dataset_baru"].replace("\\", "/").split("/")
        s = f"{p[0]}/{p[1].lower()}/{p[2].split('.rf.')[0]}"
        if r["jenis"] == "TestSet_lama":
            flag[s].add("testset")
        elif r["pasangan"].replace("\\", "/").startswith("Original Images"):
            flag[s].add("lama_berlabel")      # foto asal patch model lama
        else:
            flag[s].add("lama_pralatih")      # hanya dipakai pra-latih rotasi (tanpa label)
    g_cls, g_flag = defaultdict(set), defaultdict(set)
    for s in srcs:
        g_cls[grp[s]].add(s.split("/")[1]); g_flag[grp[s]] |= flag[s]

    buang = {"testset_lama": set(), "label_bertentangan": set()}
    for g in set(grp.values()):
        if "testset" in g_flag[g]:
            buang["testset_lama"].add(g)
        elif len(g_cls[g]) > 1:
            buang["label_bertentangan"].add(g)
    bad = set().union(*buang.values())

    # ---- split baru per kelompok (7 lipatan: 1 test, 1 val, 5 train ~ 71/14/14)
    keep_src = [s for s in srcs if grp[s] not in bad]
    y = np.array([1 if s.split("/")[1] == "ulcer" else 0 for s in keep_src])
    g = np.array([grp[s] for s in keep_src])
    folds = list(StratifiedGroupKFold(7, shuffle=True, random_state=SEED).split(keep_src, y, g))
    split = {}
    for k, (_, idx) in enumerate(folds):
        for i in idx:
            split[keep_src[i]] = "test" if k == 0 else "val" if k == 1 else "train"

    # ---- ROI per foto (dihitung sekali)
    data = []
    for it in items:
        s = it["src"]
        if s not in split:
            continue
        roi, _ = roi_of(Image.open(ROOT / it["path"]).convert("RGB"))
        data.append(dict(it, group=int(grp[s]), split=split[s], label=1 if it["cls"] == "ulcer" else 0,
                         lama_berlabel="lama_berlabel" in flag[s], roi=roi))

    st = Counter((d["split"], d["cls"]) for d in data)
    st_src = Counter((split[s], s.split("/")[1]) for s in keep_src)
    seen_old = Counter((split[s], s.split("/")[1]) for s in keep_src if "lama_berlabel" in flag[s])
    ringkas = dict(
        foto_asal_awal=len(srcs), kelompok=len(set(grp.values())),
        kelompok_gabungan=int(sum(1 for v in Counter(grp.values()).values() if v > 1)),
        dibuang={k: dict(kelompok=len(v), foto_asal=sum(1 for s in srcs if grp[s] in v)) for k, v in buang.items()},
        foto_asal_dipakai=len(keep_src),
        split_foto_asal={f"{a}/{b}": n for (a, b), n in sorted(st_src.items())},
        split_berkas={f"{a}/{b}": n for (a, b), n in sorted(st.items())},
        pernah_dilihat_model_lama={f"{a}/{b}": n for (a, b), n in sorted(seen_old.items())},
        roi_tidak_ketemu=sum(1 for d in data if not d["roi"]["found"]),
    )
    json.dump(dict(ringkasan=ringkas, data=data), open(OUT / "data.json", "w"), indent=0)
    print(json.dumps(ringkas, indent=1))


if __name__ == "__main__":
    main()
