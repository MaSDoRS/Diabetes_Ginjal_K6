"""
LANGKAH 2 - Training transfer learning (MobileNetV2) dari manifest.csv

Contoh biner (normal vs ulkus), dataset 2:
  python 02_train.py --manifest manifest_d2.csv --out model_biner --positive ulcer
Contoh tingkat keparahan, dataset 1:
  python 02_train.py --manifest manifest_d1.csv --out model_grade

Catatan:
- Normalisasi (preprocess_input) sudah DI DALAM model, jadi di web cukup kirim piksel 0-255.
- Untuk 2 kelas, threshold dipilih di data VALIDASI supaya recall ulkus >= --target-recall
  (skrining: lebih baik false alarm daripada ulkus terlewat).
- Hasil: model.keras, saved_model/, classes.json, metrics.json
Instal: pip install tensorflow pandas scikit-learn tensorflowjs
"""
import argparse, json, os
import numpy as np
import pandas as pd
import tensorflow as tf
from sklearn.metrics import classification_report, confusion_matrix, roc_auc_score
from sklearn.utils.class_weight import compute_class_weight


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--out", default="model_out")
    ap.add_argument("--img", type=int, default=224)
    ap.add_argument("--bs", type=int, default=32)
    ap.add_argument("--epochs1", type=int, default=8)
    ap.add_argument("--epochs2", type=int, default=12)
    ap.add_argument("--positive", default="ulcer", help="nama kelas 'ulkus' (khusus biner)")
    ap.add_argument("--target-recall", type=float, default=0.95)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--limit", type=int, default=0, help="uji cepat: pakai hanya N gambar train")
    a = ap.parse_args()
    tf.keras.utils.set_random_seed(a.seed)
    os.makedirs(a.out, exist_ok=True)

    df = pd.read_csv(a.manifest)
    if "drop" in df: df = df[~df["drop"].astype(bool)]
    classes = sorted(df.label.unique())
    cid = {c: i for i, c in enumerate(classes)}
    df["y"] = df.label.map(cid)
    tr, va, te = (df[df.split == s] for s in ("train", "val", "test"))
    if a.limit:
        tr = tr.sample(min(a.limit, len(tr)), random_state=a.seed)
        va = va.sample(min(max(a.limit // 4, 16), len(va)), random_state=a.seed)
        te = te.sample(min(max(a.limit // 4, 16), len(te)), random_state=a.seed)
    print("Kelas:", classes, "| train/val/test:", len(tr), len(va), len(te))

    def load(path, y):
        x = tf.io.read_file(path)
        x = tf.io.decode_image(x, channels=3, expand_animations=False)
        x = tf.image.resize(x, (a.img, a.img))
        return x, y

    def ds(d, train):
        d_ = tf.data.Dataset.from_tensor_slices((d.path.values, d.y.values))
        if train: d_ = d_.shuffle(len(d), seed=a.seed)
        return d_.map(load, num_parallel_calls=tf.data.AUTOTUNE).batch(a.bs).prefetch(tf.data.AUTOTUNE)

    dtr, dva, dte = ds(tr, True), ds(va, False), ds(te, False)

    aug = tf.keras.Sequential([
        tf.keras.layers.RandomFlip("horizontal_and_vertical"),
        tf.keras.layers.RandomRotation(0.15),
        tf.keras.layers.RandomZoom(0.15),
        tf.keras.layers.RandomBrightness(0.2, value_range=(0, 255)),
        tf.keras.layers.RandomContrast(0.2),
    ])
    base = tf.keras.applications.MobileNetV2(include_top=False, weights="imagenet",
                                             input_shape=(a.img, a.img, 3))
    base.trainable = False
    inp = tf.keras.Input((a.img, a.img, 3))
    x = aug(inp)  # augmentasi hanya aktif saat training
    x = tf.keras.applications.mobilenet_v2.preprocess_input(x)
    x = base(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    out = tf.keras.layers.Dense(len(classes), activation="softmax")(x)
    model = tf.keras.Model(inp, out)

    cw = compute_class_weight("balanced", classes=np.arange(len(classes)), y=tr.y.values)
    cw = {i: float(w) for i, w in enumerate(cw)}
    print("Class weight:", cw)
    loss = tf.keras.losses.SparseCategoricalCrossentropy()
    es = tf.keras.callbacks.EarlyStopping(patience=4, restore_best_weights=True, monitor="val_loss")

    model.compile(tf.keras.optimizers.Adam(1e-3), loss, metrics=["accuracy"])
    model.fit(dtr, validation_data=dva, epochs=a.epochs1, class_weight=cw, callbacks=[es])

    base.trainable = True
    for l in base.layers[:-40]: l.trainable = False
    for l in base.layers:
        if isinstance(l, tf.keras.layers.BatchNormalization): l.trainable = False
    model.compile(tf.keras.optimizers.Adam(1e-5), loss, metrics=["accuracy"])
    model.fit(dtr, validation_data=dva, epochs=a.epochs2, class_weight=cw, callbacks=[es])

    def predict(d_):
        p = model.predict(d_, verbose=0)
        return p
    pva, pte = predict(dva), predict(dte)
    yva, yte = va.y.values, te.y.values
    metrics = {"classes": classes, "n_test": int(len(te))}

    if len(classes) == 2:
        pos = cid[a.positive] if a.positive else 1
        sva, ste = pva[:, pos], pte[:, pos]
        yv, yt = (yva == pos).astype(int), (yte == pos).astype(int)
        def pick(target):
            for t_ in np.linspace(0.95, 0.01, 95):  # threshold tertinggi yang memenuhi recall target
                if ((sva >= t_) & (yv == 1)).sum() / max(yv.sum(), 1) >= target:
                    return float(t_)
            return 0.01
        thr = pick(a.target_recall)   # >= thr  -> "luka terdeteksi"
        thr99 = min(pick(0.99), thr)  # antara thr99 dan thr -> "tidak yakin"
        pred = (ste >= thr).astype(int)
        tp = int(((pred == 1) & (yt == 1)).sum()); fn = int(((pred == 0) & (yt == 1)).sum())
        tn = int(((pred == 0) & (yt == 0)).sum()); fp = int(((pred == 1) & (yt == 0)).sum())
        per = {}
        if "source" in te:
            srcs = te.source.values
            for sname in sorted(set(srcs)):
                mk = srcs == sname
                p_, y_ = pred[mk], yt[mk]
                per[sname] = dict(n=int(mk.sum()), ulcer=int(y_.sum()),
                                  sensitivity=float(((p_ == 1) & (y_ == 1)).sum() / max(y_.sum(), 1)) if y_.sum() else None,
                                  specificity=float(((p_ == 0) & (y_ == 0)).sum() / max((y_ == 0).sum(), 1)) if (y_ == 0).sum() else None)
            print("Per sumber (test):", json.dumps(per, indent=1))
        metrics.update(per_source=per, positive=classes[pos], threshold=thr, threshold_recall99=thr99,
                       val_sensitivity=float(((sva >= thr) & (yv == 1)).sum() / max(yv.sum(), 1)), auc=float(roc_auc_score(yt, ste)),
                       sensitivity=tp / max(tp + fn, 1), specificity=tn / max(tn + fp, 1),
                       tp=tp, fn=fn, tn=tn, fp=fp)
    else:
        pred = pte.argmax(1)
        metrics["confusion"] = confusion_matrix(yte, pred).tolist()
        metrics["report"] = classification_report(yte, pred, target_names=classes, output_dict=True)
        print(classification_report(yte, pred, target_names=classes))
    print(json.dumps({k: v for k, v in metrics.items() if k != "report"}, indent=2))

    json.dump(classes, open(os.path.join(a.out, "classes.json"), "w"))
    json.dump(metrics, open(os.path.join(a.out, "metrics.json"), "w"), indent=2)
    model.save(os.path.join(a.out, "model.keras"))
    sm = os.path.join(a.out, "saved_model")
    try: model.export(sm)
    except AttributeError: tf.saved_model.save(model, sm)
    print("\nEkspor ke web (jalankan ini):")
    print(f"tensorflowjs_converter --input_format=tf_saved_model {sm} {os.path.join(a.out, 'tfjs')}")


if __name__ == "__main__":
    main()
