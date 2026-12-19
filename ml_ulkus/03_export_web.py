"""
03 - Buat model khusus inferensi untuk web (tanpa layer augmentasi/normalisasi), cek hasilnya
sama dengan model asli, lalu simpan sebagai model_web.keras.

  python 03_export_web.py --model model_out/model.keras --out model_out/model_web.keras

CATATAN: normalisasi dilakukan di JavaScript sebelum model:  piksel/127.5 - 1
"""
import argparse
import numpy as np
import tensorflow as tf

ap = argparse.ArgumentParser()
ap.add_argument("--model", default="model_out/model.keras")
ap.add_argument("--out", default="model_out/model_web.keras")
a = ap.parse_args()

m = tf.keras.models.load_model(a.model)
base = next(l for l in m.layers if isinstance(l, tf.keras.Model) and "mobilenet" in l.name.lower())
dense = m.layers[-1]
inp = tf.keras.Input((224, 224, 3))            # masukan SUDAH dinormalisasi ke [-1, 1]
x = base(inp, training=False)
x = tf.keras.layers.GlobalAveragePooling2D()(x)
out = tf.keras.layers.Dense(dense.units, activation="softmax")(x)
w = tf.keras.Model(inp, out)
w.layers[-1].set_weights(dense.get_weights())

rng = np.random.default_rng(0)
x255 = rng.uniform(0, 255, (4, 224, 224, 3)).astype("float32")
p_old = m.predict(x255, verbose=0)
p_new = w.predict(x255 / 127.5 - 1.0, verbose=0)
print("Selisih maksimum prediksi (harus ~0):", float(np.abs(p_old - p_new).max()))
w.save(a.out)
print("Tersimpan:", a.out)
