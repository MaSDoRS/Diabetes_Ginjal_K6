"""Cek duplikat & potensi kebocoran data (data leakage).

- Hash MD5 (identik byte) + dHash 64-bit (mirip secara visual) untuk semua gambar.
- TestSet HANYA di-hash untuk memastikan tidak ada gambarnya yang ikut training.
  Isinya tidak pernah dipakai untuk melatih / memilih model.
Output: training/out/duplikat.json  (daftar file yang harus dikeluarkan dari training)
"""
import hashlib, json, os, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DS = ROOT / "dataset ulkus" / "DFU"
TEST = ROOT.parent / "TestSet"
if not TEST.exists():
    TEST = DS / "TestSet"          # letak bawaan dataset Kaggle
OUT = ROOT / "training" / "out"; OUT.mkdir(parents=True, exist_ok=True)
EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"}


def dhash(p):
    im = Image.open(p).convert("L").resize((9, 8), Image.BILINEAR)
    px = list(im.getdata())
    v = 0
    for r in range(8):
        for c in range(8):
            v = (v << 1) | (px[r * 9 + c] > px[r * 9 + c + 1])
    return v


def scan(folder):
    res = []
    for p in sorted(folder.rglob("*")):
        if p.suffix.lower() in EXT:
            try:
                res.append((p, hashlib.md5(p.read_bytes()).hexdigest(), dhash(p)))
            except Exception as e:
                print("Gagal baca", p, e)
    return res


train = [t for t in scan(DS) if "TestSet" not in t[0].relative_to(DS).parts]
test = scan(TEST) if TEST.exists() else []
print(f"gambar dataset: {len(train)} | TestSet (hash saja): {len(test)}")

test_md5 = {m for _, m, _ in test}
test_dh = [d for _, _, d in test]
ham = lambda a, b: bin(a ^ b).count("1")

leak, seen, dup = [], {}, []
for p, m, d in train:
    rel = str(p.relative_to(DS))
    if m in test_md5 or any(ham(d, t) <= 4 for t in test_dh):
        leak.append(rel)
    if m in seen:
        dup.append([rel, seen[m]])
    else:
        seen[m] = rel

json.dump({"bocor_ke_testset": leak, "duplikat_identik": dup}, open(OUT / "duplikat.json", "w"), indent=1)
print("mirip/identik dgn TestSet:", len(leak))
for l in leak[:30]:
    print("  ", l)
print("duplikat identik di dataset:", len(dup))
