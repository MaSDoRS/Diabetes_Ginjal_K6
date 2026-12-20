// Uji kesamaan JS vs Keras pada SATU FOTO UTUH (bukan patch): peta z per sel & skor jendela.
//   node training/parity_foto.js training/out_foto/<run>
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const U = require(path.join(ROOT, 'assets/js/ulkus.js'));
const RD = path.resolve(process.argv[2]);
const spec = JSON.parse(fs.readFileSync(path.join(RD, 'ulkus-model.json')));
const buf = fs.readFileSync(path.join(RD, 'ulkus-model.bin'));
const model = { spec, weights: new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)) };

function npy(p) {
  const b = fs.readFileSync(p), hl = b.readUInt16LE(8), hdr = b.slice(10, 10 + hl).toString();
  const shape = hdr.match(/\(([^)]*)\)/)[1].split(',').filter(s => s.trim()).map(Number);
  const d = b.slice(10 + hl);
  const arr = hdr.includes("'|u1'") ? new Uint8Array(d) : new Float32Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.length));
  return { shape, arr };
}
const X = npy(path.join(RD, 'parity_foto_x.npy')), Z = npy(path.join(RD, 'parity_foto_z.npy'));
const C = npy(path.join(RD, 'parity_foto_cell.npy'));
const [h, w] = X.shape, data = new Float32Array(h * w * 3);
for (let i = 0; i < data.length; i++) data[i] = X.arr[i] / 127.5 - 1;
const t0 = Date.now();
const F = U._internal.runTrunk(model, { h, w, c: 3, data }).feat;
const cs = U._internal.cellScores(model, F);
if (cs.h !== Z.shape[0] || cs.w !== Z.shape[1]) { console.log('grid beda', cs.h, cs.w, Z.shape); process.exit(1); }
let maxErr = 0;
for (let i = 0; i < cs.z.length; i++) maxErr = Math.max(maxErr, Math.abs(cs.z[i] + cs.bias - Z.arr[i]));
// skor foto = jendela 7x7 tertinggi yang berkulit >= minFoot (rumus finish() di ulkus.js)
function score(zv, bias) {
  const win = Math.min(7, cs.h, cs.w); let best = -1e9, any = false;
  for (let y = 0; y + win <= cs.h; y++) for (let x = 0; x + win <= cs.w; x++) {
    let s = 0, k = 0;
    for (let a = 0; a < win; a++) for (let b = 0; b < win; b++) { s += zv[(y + a) * cs.w + x + b] + bias; k += C.arr[(y + a) * cs.w + x + b]; }
    if (k / (win * win) >= spec.infer.minFoot) { any = true; best = Math.max(best, s / (win * win)); }
  }
  return best;
}
const sJ = score(cs.z, cs.bias), sK = score(Z.arr, 0), T = spec.temperature;
const p = v => 1 / (1 + Math.exp(-v / T));
console.log(`foto ${w}x${h}, grid ${cs.w}x${cs.h}, ${Date.now() - t0} ms`);
console.log(`selisih maks z per sel: ${maxErr.toExponential(2)} | skor foto JS ${p(sJ).toFixed(5)} vs Keras ${p(sK).toFixed(5)}`);
process.exit(maxErr < 1e-3 && Math.abs(p(sJ) - p(sK)) < 1e-4 ? 0 : 1);
