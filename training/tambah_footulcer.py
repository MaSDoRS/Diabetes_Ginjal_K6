"""CekKaki.id — ubah dataset FootUlcer (foto kaki UTUH + mask luka) menjadi potongan 224x224
yang bisa dipakai training.py, supaya model belajar dari foto yang lebih mirip foto pengguna.

Letakkan dataset di:   dataset ulkus/FootUlcer/{train,validation}/{images,labels}
Jalankan:              python training/tambah_footulcer.py
Hasil:                 dataset ulkus/FootUlcer_patch/{train,validation}/{ulkus,normal}/*.png
                       dataset ulkus/FootUlcer_patch/peta.json  (foto asal tiap potongan)

Cara kerja (langkah berurutan):
  1. Baca foto + mask. Pinggiran hitam (padding) pada foto dibuang dari area yang boleh dipotong.
  2. ULKUS  : tiap bercak mask (maks. 2 terbesar per foto) -> potongan persegi sekitar luka (1,6x ukuran luka).
  3. NORMAL : potongan acak di LUAR luka (diberi margin) yang berisi kulit (aturan warna YCbCr).
  4. Foto yang maskernya kosong dilewati (mask kosong bisa berarti luka yang tidak diberi label).
Split 'train' dipakai melatih; split 'validation' TIDAK dipakai melatih, hanya untuk uji eksternal.
"""
import json, random, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "dataset ulkus" / "FootUlcer"
OUT = ROOT / "dataset ulkus" / "FootUlcer_patch"
S = 224
SEED = 42
MAX_ULKUS_PER_FOTO = 2
NEG_PER_FOTO = 2
rng = random.Random(SEED)


def kulit(rgb):
    """Aturan warna kulit YCbCr (sama dengan assets/js/ulkus.js)."""
    r, g, b = [rgb[..., i].astype(np.float32) for i in range(3)]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    return (y > 40) & (cr >= 133) & (cr <= 185) & (cb >= 72) & (cb <= 135)


def area_isi(img):
    """Kotak area foto yang bukan padding hitam: (x0, y0, x1, y1)."""
    ada = img.max(axis=2) > 12
    kolom = np.nonzero(ada.mean(axis=0) > 0.05)[0]
    baris = np.nonzero(ada.mean(axis=1) > 0.05)[0]
    if len(kolom) == 0 or len(baris) == 0:
        return 0, 0, img.shape[1], img.shape[0]
    return int(kolom[0]), int(baris[0]), int(kolom[-1]) + 1, int(baris[-1]) + 1


def potong(im, cx, cy, side, area):
    """Potong persegi sisi 'side' berpusat (cx, cy), digeser agar tetap di dalam 'area'."""
    x0a, y0a, x1a, y1a = area
    side = int(min(side, x1a - x0a, y1a - y0a))
    x0 = int(min(max(x0a, cx - side / 2), x1a - side))
    y0 = int(min(max(y0a, cy - side / 2), y1a - side))
    return im.crop((x0, y0, x0 + side, y0 + side)).resize((S, S), Image.BICUBIC), (x0, y0, x0 + side, y0 + side)


def proses(split):
    peta, n_ulkus, n_normal, n_kosong = {}, 0, 0, 0
    for sub in ("ulkus", "normal"):
        (OUT / split / sub).mkdir(parents=True, exist_ok=True)
    for f in sorted((SRC / split / "images").glob("*.png")):
        mask = np.asarray(Image.open(SRC / split / "labels" / f.name).convert("L")) > 127
        if mask.sum() == 0:
            n_kosong += 1
            continue
        im = Image.open(f).convert("RGB"); arr = np.asarray(im)
        area = area_isi(arr)
        src = f"FU:{split}/{f.stem}"

        # ---- langkah 2: potongan ULKUS dari bercak mask (bercak berdekatan digabung)
        lab, n = ndi.label(ndi.binary_dilation(mask, iterations=8))
        komp = []
        for i in range(1, n + 1):
            ys, xs = np.nonzero(mask & (lab == i))
            if len(xs) >= 150:
                komp.append((len(xs), xs.min(), ys.min(), xs.max(), ys.max()))
        komp.sort(reverse=True)
        sisi_luka = []
        for k, (_, x0, y0, x1, y1) in enumerate(komp[:MAX_ULKUS_PER_FOTO]):
            sisi = max(x1 - x0, y1 - y0) + 1
            sisi_luka.append(sisi)
            crop, _ = potong(im, (x0 + x1) / 2, (y0 + y1) / 2, max(64, sisi * 1.6), area)
            nama = f"{split}/ulkus/{f.stem}_{k}.png"
            crop.save(OUT / nama); peta[nama] = {"src": src, "kind": "ulkus"}; n_ulkus += 1
        if not sisi_luka:
            continue

        # ---- langkah 3: potongan NORMAL di luar luka (margin 25% sisi), harus berisi kulit
        sisi_ref = int(np.median(sisi_luka))
        dekat = ndi.binary_dilation(mask, iterations=max(8, int(sisi_ref * 0.25)))
        dapat, coba = 0, 0
        while dapat < NEG_PER_FOTO and coba < 150:
            coba += 1
            s = int(min(max(64, sisi_ref * rng.uniform(0.9, 1.6)), area[2] - area[0], area[3] - area[1]))
            x0 = rng.randint(area[0], area[2] - s); y0 = rng.randint(area[1], area[3] - s)
            if dekat[y0:y0 + s, x0:x0 + s].any():
                continue
            kotak = arr[y0:y0 + s, x0:x0 + s]
            if kulit(kotak).mean() < 0.5 or kotak.mean() < 40:
                continue
            nama = f"{split}/normal/{f.stem}_{dapat}.png"
            Image.fromarray(kotak).resize((S, S), Image.BICUBIC).save(OUT / nama)
            peta[nama] = {"src": src, "kind": "normal"}; dapat += 1; n_normal += 1
    print(f"{split:11s}: ulkus {n_ulkus} | normal {n_normal} | foto bermask kosong dilewati {n_kosong}")
    return peta


if __name__ == "__main__":
    if not SRC.exists():
        sys.exit(f"Folder tidak ditemukan: {SRC}\nLetakkan dataset FootUlcer di sana (berisi train/validation).")
    semua = {}
    for sp in ("train", "validation"):
        semua.update(proses(sp))
    json.dump(semua, open(OUT / "peta.json", "w"), indent=0)
    print("Selesai ->", OUT)
