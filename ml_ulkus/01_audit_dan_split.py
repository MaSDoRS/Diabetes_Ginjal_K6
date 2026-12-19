"""
LANGKAH 1 (revisi) - Audit semua dataset SEKALIGUS + split per GRUP (anti kebocoran)

Yang dilakukan:
1. Memindai semua gambar di bawah --data (mis. data/ds1_DFU, data/ds2_..., data/ds3_...).
2. Menebak label (normal / ulcer) dari NAMA FOLDER. Semua folder grade/ulkus -> "ulcer".
   Folder yang tidak dikenali dibuang dan DICETAK supaya bisa kamu cek.
3. Mengelompokkan gambar yang sama/mirip (dHash) LINTAS dataset, dan opsional
   foto pasien sama beda sudut (embedding, hanya dalam satu dataset).
4. Membagi train/val/test per GRUP, jadi satu grup tidak pernah terpecah.
5. Menulis manifest.csv + inventory.csv (daftar folder & label tebakan).

Pakai:
  python 01_audit_dan_split.py --data data --out manifest.csv
  python 01_audit_dan_split.py --data data --out manifest.csv --use-embeddings   (lebih teliti, lebih lambat)
"""
import argparse, os, re
import numpy as np
import pandas as pd
from PIL import Image
from sklearn.model_selection import StratifiedGroupKFold

EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
NORMAL_T = {"normal", "healthy", "control", "controls", "sehat", "negative",
            "nonulcer", "noulcer", "nondfu", "nodfu", "non", "no"}
ULCER_T = {"ulcer", "ulcers", "ulcus", "ulser", "ulceration", "dfu", "wound", "wounds",
           "abnormal", "infection", "infected", "ischaemia", "ischemia", "positive",
           "grade", "wagner", "luka"}
EXCLUDE_T = {"mask", "masks", "label", "labels", "annotation", "annotations",
             "segmentation", "groundtruth", "gt", "thermal", "depth", "json"}
POP = np.array([bin(i).count("1") for i in range(256)], dtype=np.uint8)


def toks(s):
    return [t for t in re.split(r"[^a-z0-9]+", s.lower()) if t]


def guess_label(dirs):
    """dirs = nama folder antara dataset dan file. Cek dari yang terdalam."""
    for d in reversed(dirs):
        t = set(toks(d))
        if t & NORMAL_T:
            return "normal"
        if t & ULCER_T or any(x.startswith("grade") for x in t):
            return "ulcer"
    return None


EXCLUDE_FOLDERS = ["original images", "testset", "transfer-learning"]  # tidak dipakai (lihat catatan)
_mask_cache = {}


def mask_label(path):
    """ds3: gambar di .../images/x.jpg, mask di .../labels/x.*  -> mask kosong = normal."""
    d, f = os.path.split(path)
    ld = os.path.join(os.path.dirname(d), "labels")
    if ld not in _mask_cache:
        _mask_cache[ld] = {os.path.splitext(x)[0]: os.path.join(ld, x)
                           for x in os.listdir(ld)} if os.path.isdir(ld) else {}
    mp = _mask_cache[ld].get(os.path.splitext(f)[0])
    if mp is None:
        return None
    try:
        return "ulcer" if np.asarray(Image.open(mp).convert("L")).max() > 0 else "normal"
    except Exception:
        return None


def decide(path, source, dirs, fname):
    full = "/".join([source] + dirs).lower()
    if any(k in full for k in EXCLUDE_FOLDERS):
        return None
    if any(set(toks(d)) & EXCLUDE_T for d in dirs) or (set(toks(os.path.splitext(fname)[0])) & {"mask", "label", "seg"}):
        return None
    for d in reversed(dirs):                      # ds2: Grade 0 = normal, Grade 1 = ambigu (dibuang)
        m = re.search(r"grade[\s_-]*(\d)", d.lower())
        if m:
            g = int(m.group(1))
            return "normal" if g == 0 else (None if g == 1 else "ulcer")
    if dirs and dirs[-1].lower() == "images":     # ds3 (format segmentasi)
        return mask_label(path)
    return guess_label(dirs or [source])


def collect(root):
    rows = []
    for dp, _, files in os.walk(root):
        for f in files:
            if os.path.splitext(f)[1].lower() not in EXT:
                continue
            p = os.path.join(dp, f)
            parts = os.path.relpath(p, root).split(os.sep)
            source, dirs = parts[0], parts[1:-1]
            rows.append((p, source, "/".join([source] + dirs), decide(p, source, dirs, f)))
    return pd.DataFrame(rows, columns=["path", "source", "folder", "label"])


def dhash(path):
    try:
        im = Image.open(path).convert("L").resize((9, 8), Image.LANCZOS)
    except Exception:
        return None
    a = np.asarray(im, dtype=np.int16)
    return np.packbits((a[:, 1:] > a[:, :-1]).flatten())  # 8 byte


def hash_pairs(H, thr, c=256):
    n = len(H)
    pairs = []
    for s in range(0, n, c):
        x = np.bitwise_xor(H[s:s + c][:, None, :], H[None, :, :])
        d = POP[x].sum(-1)
        ii, jj = np.where(d <= thr)
        for i, j in zip(ii + s, jj):
            if i < j:
                pairs.append((i, j))
    return pairs


def embeddings(paths, size=224, bs=32):
    import tensorflow as tf
    m = tf.keras.applications.MobileNetV2(include_top=False, weights="imagenet",
                                          pooling="avg", input_shape=(size, size, 3))
    out = []
    for i in range(0, len(paths), bs):
        batch = [np.asarray(Image.open(p).convert("RGB").resize((size, size)), dtype=np.float32)
                 for p in paths[i:i + bs]]
        x = tf.keras.applications.mobilenet_v2.preprocess_input(np.stack(batch))
        out.append(m.predict(x, verbose=0))
        if (i // bs) % 20 == 0:
            print(f"  embedding {i}/{len(paths)}")
    e = np.concatenate(out)
    return e / (np.linalg.norm(e, axis=1, keepdims=True) + 1e-9)


class UF:
    def __init__(self, n): self.p = list(range(n))
    def find(self, x):
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]
            x = self.p[x]
        return x
    def union(self, a, b): self.p[self.find(a)] = self.find(b)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--out", default="manifest.csv")
    ap.add_argument("--hash-thr", type=int, default=6, help="jarak Hamming dHash (0-64)")
    ap.add_argument("--use-embeddings", action="store_true")
    ap.add_argument("--emb-thr", type=float, default=0.95)
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()

    df = collect(a.data)
    print(f"Total file gambar ditemukan: {len(df)}")
    inv = (df.groupby(["folder", "label"], dropna=False).size().reset_index(name="jumlah"))
    inv.to_csv("inventory.csv", index=False)
    print("\n=== INVENTARIS FOLDER (cek label tebakan!) ===")
    print(inv.to_string(index=False))

    unk = df[df.label.isna()]
    if len(unk):
        print(f"\n[!] {len(unk)} gambar DIBUANG (label tak dikenali / mask / termal). Folder:")
        print(unk.folder.value_counts().to_string())
        print("    Kalau ada yang seharusnya dipakai, beri tahu aku nama folder & labelnya.")
    df = df[df.label.notna()].reset_index(drop=True)

    print("\nMembaca & menghitung hash...")
    hs = [dhash(p) for p in df.path]
    ok = [h is not None for h in hs]
    if not all(ok):
        print(f"  {len(ok) - sum(ok)} gambar rusak dibuang")
    df = df[ok].reset_index(drop=True)
    H = np.stack([h for h in hs if h is not None])
    n = len(df)

    uf = UF(n)
    pairs = hash_pairs(H, a.hash_thr)
    for i, j in pairs:
        uf.union(i, j)
    print(f"Pasangan near-duplicate (dHash <= {a.hash_thr}): {len(pairs)}")

    if a.use_embeddings:
        print("Menghitung embedding (CNN)...")
        E = embeddings(list(df.path))
        src = pd.factorize(df.source)[0]  # dataset -> angka (aman untuk pandas baru)
        cnt = 0
        for s in range(0, n, 512):
            sim = E[s:s + 512] @ E.T
            ii, jj = np.where((sim >= a.emb_thr) & (src[s:s + 512, None] == src[None, :]))
            for i, j in zip(ii + s, jj):
                if i < j:
                    uf.union(i, j); cnt += 1
        print(f"Pasangan mirip (embedding >= {a.emb_thr}, dalam dataset yang sama): {cnt}")

    df["group"] = [uf.find(i) for i in range(n)]
    sizes = df.group.value_counts()
    print(f"\nGrup unik: {df.group.nunique()} dari {n} gambar | grup terbesar: {sizes.iloc[0]} gambar")
    if sizes.iloc[0] > 0.05 * n:
        print("[!] Ada grup raksasa (>5% data). Naikkan --emb-thr atau turunkan --hash-thr.")
    cross = df.groupby("group").source.nunique()
    print(f"Grup yang berisi gambar dari >1 dataset (duplikat LINTAS dataset): {int((cross > 1).sum())}"
          f" (mencakup {int(df.group.isin(cross[cross > 1].index).sum())} gambar)")

    sg = StratifiedGroupKFold(n_splits=10, shuffle=True, random_state=a.seed)
    df["split"] = "train"
    strat = pd.factorize(df.source + "|" + df.label)[0]  # seimbang per sumber DAN label
    for k, (_, te) in enumerate(sg.split(df, strat, df.group)):
        if k == 0: df.loc[df.index[te], "split"] = "test"
        elif k == 1: df.loc[df.index[te], "split"] = "val"
    df["drop"] = False

    print("\nDistribusi akhir (split x label):")
    print(df.groupby(["split", "label"]).size().unstack(fill_value=0))
    print("\nDistribusi split x sumber x label:")
    print(df.assign(src=df.source.str[:3]).groupby(["split", "src", "label"]).size().unstack(fill_value=0))
    print("\nDistribusi per dataset asal:")
    print(df.groupby(["source", "label"]).size().unstack(fill_value=0))
    bad = df.groupby("group").split.nunique()
    print("Grup yang masih lintas split:", int((bad > 1).sum()), "(harus 0)")

    df[["path", "label", "source", "group", "split", "drop"]].to_csv(a.out, index=False)
    print(f"\nTersimpan: {a.out}")


if __name__ == "__main__":
    main()
