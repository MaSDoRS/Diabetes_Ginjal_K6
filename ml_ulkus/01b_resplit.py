"""
01b - Seimbangkan normal ds2 (foto kaki utuh) di val & test, dari manifest.csv yang sudah ada.
Grup TIDAK diubah dan embedding TIDAK dihitung ulang -> cepat.

Cara kerja:
1. Grup yang berisi normal ds2 dipilih langsung untuk val dan test sampai jumlah fotonya
   mendekati --target (grup utuh, jadi tidak ada kebocoran).
2. Sisa data dibagi seperti biasa per grup (stratifikasi sumber+label).

  python 01b_resplit.py --manifest manifest.csv --out manifest_final.csv
"""
import argparse
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold


def pick_groups(sizes, target, rng, avoid=(), tries=2000, min_groups=3):
    """Pilih himpunan grup (dict gid->ukuran) dengan total foto ~ target."""
    gids = [g for g in sizes if g not in avoid]
    best, best_err = None, 1e9
    for _ in range(tries):
        rng.shuffle(gids)
        tot, chosen = 0, []
        for g in gids:
            if tot + sizes[g] <= target * 1.3:
                chosen.append(g); tot += sizes[g]
            if tot >= target:
                break
        err = abs(tot - target) + (50 if len(chosen) < min_groups else 0)
        if err < best_err:
            best, best_err = list(chosen), err
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", default="manifest.csv")
    ap.add_argument("--out", default="manifest_final.csv")
    ap.add_argument("--target", type=int, default=18, help="foto normal ds2 yang diinginkan di val dan di test")
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)

    df = pd.read_csv(a.manifest)
    foot = df.source.str.startswith("ds2") & (df.label == "normal")
    sizes = df[foot].groupby("group").size().to_dict()
    print(f"Normal ds2: {int(foot.sum())} foto dalam {len(sizes)} grup (terbesar: {max(sizes.values())})")

    g_test = pick_groups(sizes, a.target, rng)
    g_val = pick_groups(sizes, a.target, rng, avoid=set(g_test))
    df["split"] = "train"
    fixed = df.group.isin(set(sizes))  # SEMUA grup normal ds2 sudah ditetapkan (sisanya = train)
    df.loc[df.group.isin(g_test), "split"] = "test"
    df.loc[df.group.isin(g_val), "split"] = "val"

    rest = df[~fixed]
    strat = pd.factorize(rest.source + "|" + rest.label)[0]
    sg = StratifiedGroupKFold(n_splits=10, shuffle=True, random_state=a.seed)
    for k, (_, te) in enumerate(sg.split(rest, strat, rest.group)):
        if k == 0: df.loc[rest.index[te], "split"] = "test"
        elif k == 1: df.loc[rest.index[te], "split"] = "val"

    d2 = df.assign(src=df.source.str[:3])
    print("\nDistribusi split x sumber x label:")
    print(d2.groupby(["split", "src", "label"]).size().unstack(fill_value=0))
    print("\nGrup normal ds2 per split:")
    print(df[foot].groupby("split").group.nunique().to_string())
    print("\nTotal per split x label:")
    print(df.groupby(["split", "label"]).size().unstack(fill_value=0))
    bad = df.groupby("group").split.nunique()
    print("\nGrup yang masih lintas split:", int((bad > 1).sum()), "(harus 0)")
    df.to_csv(a.out, index=False)
    print(f"Tersimpan: {a.out}")


if __name__ == "__main__":
    main()
