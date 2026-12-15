// Uji kesamaan inferensi JS (assets/js/ulkus.js) dengan Keras.  node training/parity_test.js
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const U = require(path.join(ROOT, 'assets/js/ulkus.js'));
const MD = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'assets/model');
const PD = process.argv[2] ? MD : path.join(ROOT, 'training/out');
const spec = JSON.parse(fs.readFileSync(path.join(MD, 'ulkus-model.json')));
const buf = fs.readFileSync(path.join(MD, 'ulkus-model.bin'));
const weights = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const model = { spec, weights };

function npy(p) {   // pembaca .npy sederhana (uint8 / float32)
  const b = fs.readFileSync(p), hl = b.readUInt16LE(8), hdr = b.slice(10, 10 + hl).toString();
  const shape = hdr.match(/\(([^)]*)\)/)[1].split(',').filter(s => s.trim()).map(Number);
  const data = b.slice(10 + hl);
  const arr = hdr.includes("'|u1'") ? new Uint8Array(data) : new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
  return { shape, arr };
}
const X = npy(path.join(PD, 'parity_x.npy'));
const ref = npy(path.join(PD, 'parity_logits.npy'));
const [n, h, w] = X.shape;
let maxErr = 0, agree = 0;
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  const d = new Float32Array(h * w * 3);
  for (let j = 0; j < d.length; j++) d[j] = X.arr[i * h * w * 3 + j] / 127.5 - 1;
  const out = U._internal.classifyPatch(model, { h, w, c: 3, data: d });
  const r = [ref.arr[i * 2], ref.arr[i * 2 + 1]];
  maxErr = Math.max(maxErr, Math.abs(out[0] - r[0]), Math.abs(out[1] - r[1]));
  if ((out[1] > out[0]) === (r[1] > r[0])) agree++;
  console.log(i, 'JS', out.map(v => v.toFixed(4)).join(' '), '| Keras', r.map(v => v.toFixed(4)).join(' '));
}
console.log(`selisih maks logit: ${maxErr.toExponential(2)} | kelas sama: ${agree}/${n} | ${((Date.now() - t0) / n).toFixed(0)} ms/patch`);
process.exit(maxErr < 1e-3 && agree === n ? 0 : 1);
