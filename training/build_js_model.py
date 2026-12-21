"""Bungkus bobot model menjadi assets/model/ulkus-model.js (base64) agar bisa dimuat
juga saat web dibuka langsung lewat file:// (tanpa fetch)."""
import base64, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
M = ROOT / "assets" / "model"
spec = json.load(open(M / "ulkus-model.json"))
b64 = base64.b64encode((M / "ulkus-model.bin").read_bytes()).decode()
(M / "ulkus-model.js").write_text(
    "/* CekKaki.my.id — bobot model deteksi ulkus (hasil training lokal). Dibuat otomatis oleh training/build_js_model.py */\n"
    "window.CEKKAKI_MODEL={spec:" + json.dumps(spec, separators=(",", ":")) + ',b64:"' + b64 + '"};\n',
    encoding="utf-8")
print("ulkus-model.js", round((M / "ulkus-model.js").stat().st_size / 1024), "KB")

metrics = json.load(open(M / "metrics.json"))
(M / "metrics.js").write_text(
    "/* CekKaki.my.id — hasil training & validasi model (dibuat otomatis oleh training/build_js_model.py) */\n"
    "window.CEKKAKI_METRICS=" + json.dumps(metrics, separators=(",", ":")) + ";\n", encoding="utf-8")
print("metrics.js", round((M / "metrics.js").stat().st_size / 1024), "KB")
