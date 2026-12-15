"""Temukan asal setiap patch di folder Original Images (fitur SIFT + RANSAC, tahan beda skala).

Hasil (training/out/peta_patch.json):
  { "Patches/Abnormal(Ulcer)/1.jpg": {"src": "Original Images/x.jpg", "box": [x0,y0,x1,y1], "inl": n}, ... }
  (box dalam piksel foto asli; patch yang tidak ditemukan tidak dicantumkan)
Dipakai untuk:
  1. validasi berkelompok per FOTO ASLI (patch dari foto yang sama tidak terpisah antara train & validasi);
  2. contoh negatif realistis (latar, tepi kaki, jari sehat) di luar area ulkus.
"""
import json, time
from pathlib import Path
import numpy as np
import cv2
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / "dataset ulkus" / "DFU"
OUT = ROOT / "training" / "out"; OUT.mkdir(parents=True, exist_ok=True)
EXT = {".jpg", ".jpeg", ".png"}
MAXS = 1200     # sisi maks foto asli saat ekstraksi fitur


def gray(p):
    return np.asarray(Image.open(p).convert("L"), dtype=np.uint8)


sift = cv2.SIFT_create(nfeatures=4000)
t0 = time.time()
descs, owner, kps, origs = [], [], [], []
for p in sorted((DS / "Original Images").iterdir()):
    if p.suffix.lower() not in EXT:
        continue
    g = gray(p); sc = min(1.0, MAXS / max(g.shape))
    if sc < 1:
        g = cv2.resize(g, (int(g.shape[1] * sc), int(g.shape[0] * sc)), interpolation=cv2.INTER_AREA)
    k, d = sift.detectAndCompute(g, None)
    if d is None:
        continue
    oi = len(origs)
    origs.append((p, sc))
    kps.append(np.array([kp.pt for kp in k], dtype=np.float32))
    descs.append(d); owner.append(np.full(len(d), oi, dtype=np.int32))
D = np.concatenate(descs); O = np.concatenate(owner)
starts = np.cumsum([0] + [len(d) for d in descs])
print(f"foto asli {len(origs)} | deskriptor {len(D)} | {time.time() - t0:.0f}s", flush=True)
flann = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=64))
flann.add([D]); flann.train()

sift_p = cv2.SIFT_create(nfeatures=1500, contrastThreshold=0.02)
res, miss = {}, 0
patches = [p for sub in ("Patches/Abnormal(Ulcer)", "Patches/Normal(Healthy skin)") for p in sorted((DS / sub).iterdir()) if p.suffix.lower() in EXT]
for n, pp in enumerate(patches):
    g = gray(pp)
    k, d = sift_p.detectAndCompute(g, None)
    if d is None or len(k) < 6:
        miss += 1; continue
    ms = flann.knnMatch(d, k=2)
    good = [(m.queryIdx, m.trainIdx) for m, m2 in (x for x in ms if len(x) == 2) if m.distance < 0.75 * m2.distance]
    if len(good) < 6:
        miss += 1; continue
    votes = np.bincount(O[[t for _, t in good]], minlength=len(origs))
    found = None
    for oi in np.argsort(-votes)[:3]:
        if votes[oi] < 6:
            break
        pairs = [(q, t) for q, t in good if O[t] == oi]
        src = np.float32([k[q].pt for q, _ in pairs]); dst = np.float32([kps[oi][t - starts[oi]] for _, t in pairs])
        M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=4.0)
        if M is None or inl is None or inl.sum() < 6:
            continue
        s = float(np.hypot(M[0, 0], M[1, 0])); rot = float(np.degrees(np.arctan2(M[1, 0], M[0, 0])))
        corners = np.float32([[0, 0], [224, 0], [224, 224], [0, 224]])
        cc = corners @ M[:, :2].T + M[:, 2]
        sc = origs[oi][1]
        box = [float(cc[:, 0].min() / sc), float(cc[:, 1].min() / sc), float(cc[:, 0].max() / sc), float(cc[:, 1].max() / sc)]
        found = dict(src=str(origs[oi][0].relative_to(DS)).replace("\\", "/"), box=[round(v) for v in box],
                     inl=int(inl.sum()), scale=round(s / sc, 3), rot=round(rot, 1))
        break
    if found:
        res[str(pp.relative_to(DS)).replace("\\", "/")] = found
    else:
        miss += 1
    if n % 100 == 0:
        print(n, "/", len(patches), "ketemu", len(res), "gagal", miss, f"{time.time() - t0:.0f}s", flush=True)

json.dump(res, open(OUT / "peta_patch.json", "w"), indent=0)
ab = sum(1 for k in res if "Abnormal" in k); no = len(res) - ab
print(f"SELESAI: ulkus {ab}/512, normal {no}/543 ditemukan asalnya | {time.time() - t0:.0f}s")
