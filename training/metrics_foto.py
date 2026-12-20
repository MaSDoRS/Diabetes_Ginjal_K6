"""Susun assets/model/metrics.json untuk model foto utuh (Tahap C) dari hasil yang sudah ada.

Tidak melatih dan tidak menilai ulang apa pun: hanya membaca
out_foto/data.json, out_foto/keputusan.json, out_foto/<run>/hasil_val.json, out_foto/hasil_test.json.
"""
import json, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUTD = HERE / "out_foto"
ROOT = HERE.parent


def roc(pred):
    """pred: [[nama, y, p], ...] -> titik ROC [[fpr, tpr], ...] + AUC."""
    pos = sum(1 for _, y, _ in pred if y == 1); neg = len(pred) - pos
    pts, tp, fp = [[0.0, 0.0]], 0, 0
    for _, y, _ in sorted(pred, key=lambda r: -r[2]):
        if y == 1: tp += 1
        else: fp += 1
        pts.append([round(fp / neg, 4), round(tp / pos, 4)])
    return pts


def main():
    kep = json.load(open(OUTD / "keputusan.json"))
    run = kep["dipilih"]
    hv = json.load(open(OUTD / run / "hasil_val.json"))
    ht = json.load(open(OUTD / "hasil_test.json"))
    data = json.load(open(OUTD / "data.json"))["ringkasan"]
    spec = json.load(open(OUTD / run / "ulkus-model.json"))
    lama = json.load(open(ROOT / "assets/model/metrics.json"))
    pre = lama.get("pretrain", {})

    m = dict(
        versi="foto_utuh",
        generated=time.strftime("%Y-%m-%d %H:%M"),
        run=run, mode=hv["args"]["mode"], long_side=hv["args"]["long"],
        epochs=hv["args"]["epochs"], epoch_terbaik=hv["epoch_terbaik"], batch=hv["args"]["batch"],
        seed=42, params=spec.get("params"),
        duration_min=hv["durasi_menit"],
        temperature=hv["temperature"], thr=hv["thr"], thrUlcer=hv["thrUlcer"],
        pretrain=dict(final_rotation_accuracy=pre.get("final_rotation_accuracy")),
        dataset=data,
        pemilihan=kep,
        val=dict(n=hv["val_n"], auc=hv["auc_val"], pada_thr=hv["val_thr"], pada_thrUlcer=hv["val_thrUlcer"],
                 ragu=hv["val_ragu"], roc=roc(hv["val_pred"])),
        kurva=dict(val_auc=[round(h["val_auc"], 4) for h in hv["history"]],
                   loss=[round(h["loss"], 4) for h in hv["history"]]),
        test=ht,
    )
    json.dump(m, open(ROOT / "assets/model/metrics.json", "w"), indent=1)
    print("metrics.json ditulis:", run)


if __name__ == "__main__":
    main()
