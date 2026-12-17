/*
 * Render poster HTML (assets/poster/poster-*.html) menjadi PDF A4 & PNG lewat Chrome/Edge headless.
 *   node alat/render_poster.js
 * Tanpa dependensi (Node 22+: fetch & WebSocket bawaan).
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIR = path.join(__dirname, '..', 'assets', 'poster');
const NAMES = JSON.parse(fs.readFileSync(path.join(DIR, 'poster.json'), 'utf8')).poster;
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];
const exe = BROWSERS.find((p) => fs.existsSync(p));
if (!exe) { console.error('Chrome/Edge tidak ditemukan.'); process.exit(1); }

const PORT = 9350;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-'));
const br = spawn(exe, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let ws;
  for (let i = 0; i < 160 && !ws; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = l.find((t) => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch (e) { /* belum siap */ }
    if (!ws) await sleep(250);
  }
  if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pend = {};
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable');
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await send('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 2, mobile: false });
  for (const n of NAMES) {
    const url = 'file:///' + path.join(DIR, n + '.html').replace(/\\/g, '/');
    await send('Page.navigate', { url });
    await sleep(2500);                                  // tunggu font & gambar
    const fit = await send('Runtime.evaluate', { expression: 'document.querySelector(".page").scrollHeight <= document.querySelector(".page").clientHeight + 1', returnByValue: true });
    if (!fit.result.result.value) console.warn('PERINGATAN: isi ' + n + ' melebihi 1 halaman A4');
    await send('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(()=>1) : 1', awaitPromise: true });
    const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
    fs.writeFileSync(path.join(DIR, n + '.pdf'), Buffer.from(pdf.result.data, 'base64'));
    const png = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 794, height: 1123, scale: 1 } });
    fs.writeFileSync(path.join(DIR, n + '.png'), Buffer.from(png.result.data, 'base64'));
    console.log('selesai:', n + '.pdf', n + '.png');
  }
  br.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* abaikan */ }
  process.exit(0);
})().catch((e) => { console.error(e); br.kill(); process.exit(1); });
