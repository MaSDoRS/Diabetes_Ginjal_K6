/*
 * Server lokal CekKaki.my.id — tanpa dependensi (hanya modul bawaan Node.js).
 * Jalankan: node server.js   (atau klik 2x run.bat)
 * Opsi: set PORT=8080 / set NO_OPEN=1
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');

const ROOT = __dirname;
const START_PORT = Number(process.env.PORT) || 8417;
const MAX_TRIES = 20;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.apk': 'application/vnd.android.package-archive',
  '.md': 'text/plain; charset=utf-8'
};

/* Hanya folder/berkas web yang boleh diakses */
const ALLOWED = [/^\/index\.html$/, /^\/manifest\.webmanifest$/, /^\/assets\//];

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8' });
  res.end(body);
}

function serveFile(res, file, method) {
  const ext = path.extname(file).toLowerCase();
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, '404 - Berkas tidak ditemukan');
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    if (method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.end()).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method Not Allowed');

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    return send(res, 400, '400 - Permintaan tidak valid');
  }

  if (pathname === '/' || !path.extname(pathname)) pathname = '/index.html';
  if (!ALLOWED.some((re) => re.test(pathname))) return send(res, 404, '404 - Berkas tidak ditemukan');

  const file = path.resolve(ROOT, '.' + pathname);
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, '403 - Akses ditolak');

  serveFile(res, file, req.method);
});

function lanAddresses(port) {
  const out = [];
  const ifaces = os.networkInterfaces();
  Object.keys(ifaces).forEach((name) => {
    (ifaces[name] || []).forEach((i) => {
      if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${port}`);
    });
  });
  return out;
}

function openBrowser(url) {
  if (process.env.NO_OPEN) return;
  const cmd = process.platform === 'win32' ? `start "" "${url}"`
    : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => { /* abaikan jika gagal membuka browser */ });
}

let port = START_PORT;
let tries = 0;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && tries < MAX_TRIES) {
    tries += 1;
    port += 1;
    setTimeout(() => server.listen(port, '0.0.0.0'), 50);
    return;
  }
  console.error('\n  [GAGAL] Server tidak dapat dijalankan: ' + err.message);
  process.exit(1);
});

server.on('listening', () => {
  const url = `http://localhost:${port}`;
  const lan = lanAddresses(port);
  console.log('');
  console.log('  ==================================================');
  console.log('   CekKaki.my.id berjalan!');
  console.log('  ==================================================');
  console.log('   Buka di komputer ini : ' + url);
  if (lan.length) {
    console.log('   Buka dari HP (Wi-Fi sama):');
    lan.forEach((u) => console.log('     ' + u));
  }
  console.log('');
  console.log('   Tekan Ctrl + C (atau tutup jendela ini) untuk berhenti.');
  console.log('  ==================================================');
  console.log('');
  openBrowser(url);
});

server.listen(port, '0.0.0.0');
