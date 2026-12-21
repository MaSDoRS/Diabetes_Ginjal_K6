"""
Membuat 3 poster A4 CekKaki.my.id lengkap dengan kode QR ke web.

    python alat/buat_poster.py --url https://alamat-web-anda/

Hasil: assets/poster/poster-1.html … poster-3.html, qr-*.svg, index.html.
Lalu jalankan `node alat/render_poster.js` untuk membuat PDF & PNG siap cetak
(atau klik 2x alat/buat_poster.bat yang menjalankan keduanya).
Butuh paket: segno  (pip install segno)
"""
import argparse, io, os, html, json

import segno

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'poster')
DEFAULT_URL = 'https://masdors.github.io/Diabetes_Ginjal_K6/'

ICONS = {
    'phone': '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    'alert': '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'droplet': '<path d="M12 2.7 6.3 8.4a8 8 0 1 0 11.4 0z"/>',
    'eye': '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'sparkles': '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
    'scissors': '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    'shoe': '<path d="M2 17h20v-1.5c0-2-1.8-3-3.8-3.5L13 11l-2-4H5.5L2 12.5z"/><path d="M2 17v2.5h20V17"/>',
    'hospital': '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M12 8v6M9 11h6"/><path d="M10 21v-3h4v3"/>',
    'foot': '<path d="M8.6 21.5c-2.3 0-3.4-1.8-3.4-4.2 0-2.6 1.3-4.3 1.3-6.6C6.5 8.6 7 6.2 9.4 6.2c2.2 0 3 1.9 3 4.4 0 2.3-1 3.6-1 5.9 0 2.3.4 5-2.8 5z"/><circle cx="14.6" cy="4.3" r="1.5"/><circle cx="17.4" cy="6.2" r="1.2"/><circle cx="19" cy="9" r="1"/>',
}


def ic(name, cls='ic'):
    return ('<svg class="%s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>') % (cls, ICONS[name])


def qr_svg(url, name):
    q = segno.make(url, error='m')
    buf = io.BytesIO()
    q.save(buf, kind='svg', scale=6, border=2, xmldecl=False, svgns=True, dark='#0F172A', light='#FFFFFF')
    svg = buf.getvalue().decode('utf-8')
    w = q.symbol_size(scale=6, border=2)[0]
    svg = svg.replace('<svg ', '<svg viewBox="0 0 %d %d" ' % (w, w), 1)
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        f.write(svg)
    return svg.replace('<svg ', '<svg class="qr__img" role="img" aria-label="Kode QR ke %s" ' % html.escape(url), 1)


CSS = '''
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; background: #E2E8F0; }
body { font-family: 'Atkinson Hyperlegible', Arial, sans-serif; color: #0F172A; }
h1, h2, h3, strong.h { font-family: 'Plus Jakarta Sans', Arial, sans-serif; }
.page { width: 210mm; height: 297mm; margin: 0 auto; background: #fff; position: relative; overflow: hidden; display: flex; flex-direction: column; }
@media screen { .page { margin: 16px auto; box-shadow: 0 10px 40px rgba(15,23,42,.2); } }
.ic { width: 1em; height: 1em; vertical-align: -.14em; }
.top { background: linear-gradient(120deg, #134E4A, #0F766E 65%, #14B8A6); color: #fff; padding: 10mm 14mm 8mm; }
.brand { display: flex; align-items: center; gap: 8px; font: 800 15pt 'Plus Jakarta Sans', Arial, sans-serif; opacity: .95; }
.brand img { width: 30px; height: 30px; background: #fff; border-radius: 8px; padding: 2px; }
.top h1 { font-size: 28pt; line-height: 1.08; margin: 4mm 0 2.5mm; letter-spacing: -.01em; }
.top p { font-size: 13.5pt; margin: 0; color: #CCFBF1; max-width: 165mm; }
.body { padding: 6mm 14mm 4mm; flex: 1; display: flex; flex-direction: column; gap: 4mm; min-height: 0; }
.lvl { border-radius: 14px; border: 3px solid var(--c); overflow: hidden; }
.lvl__head { background: var(--c); color: #fff; padding: 3mm 5mm; display: flex; align-items: baseline; gap: 10px; }
.lvl__head strong { font: 800 18pt 'Plus Jakarta Sans', Arial, sans-serif; }
.lvl__head span { font-size: 13pt; font-weight: 700; }
.lvl__body { padding: 3.5mm 5mm; background: var(--bg); display: flex; gap: 5mm; align-items: center; }
.lvl__body ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 1.6mm; font-size: 13pt; flex: 1; }
.lvl__body li { display: flex; gap: 8px; align-items: flex-start; }
.lvl__body li .ic { color: var(--c); margin-top: 3px; flex: none; }
.lvl__body img { width: 44mm; height: 30mm; object-fit: cover; border-radius: 10px; flex: none; }
.merah { --c: #B91C1C; --bg: #FEE2E2; } .oranye { --c: #C2410C; --bg: #FFEDD5; } .kuning { --c: #A16207; --bg: #FEF9C3; } .hijau { --c: #15803D; --bg: #DCFCE7; }
.steps { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
.step { border: 2px solid #CCFBF1; border-radius: 14px; padding: 4mm; background: #F0FDFA; }
.step h3 { margin: 0 0 1.5mm; font-size: 14.5pt; display: flex; gap: 8px; align-items: center; }
.step h3 .n { width: 9mm; height: 9mm; border-radius: 50%; background: #0F766E; color: #fff; display: grid; place-items: center; font-size: 12pt; flex: none; }
.step p { margin: 0; font-size: 12pt; line-height: 1.35; }
.step .big { width: 12mm; height: 12mm; color: #0F766E; float: right; margin-left: 3mm; }
.step svg.fa-art { width: 100%; height: auto; display: block; margin-bottom: 2.5mm; border-radius: 10px; }
.banner { border-radius: 14px; background: #FEE2E2; border: 2px solid #FCA5A5; color: #7F1D1D; padding: 3.5mm 5mm; font-size: 12.5pt; }
.banner strong { color: #B91C1C; font-size: 14pt; }
.banner ul { margin: 1.5mm 0 0; padding: 0; list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 1mm 6mm; }
.banner li { display: flex; gap: 6px; } .banner li .ic { color: #B91C1C; margin-top: 3px; flex: none; }
.foot { margin-top: auto; flex: none; display: flex; align-items: center; gap: 7mm; padding: 5mm 14mm 6mm; background: #0F172A; color: #E2E8F0; }
.qr { background: #fff; border-radius: 12px; padding: 2mm; flex: none; }
.qr__img { width: 32mm; height: 32mm; display: block; }
.foot__text { flex: 1; }
.foot__text strong { display: block; font: 800 18pt 'Plus Jakarta Sans', Arial, sans-serif; color: #fff; margin-bottom: 1mm; }
.foot__text span { font-size: 12pt; color: #CBD5E1; }
.foot__text .url { display: block; margin-top: 2mm; font-size: 10.5pt; color: #5EEAD4; word-break: break-all; }
.sos { flex: none; text-align: center; background: #B91C1C; color: #fff; border-radius: 14px; padding: 3mm 5mm; }
.sos b { display: block; font: 800 26pt 'Plus Jakarta Sans', Arial, sans-serif; line-height: 1; }
.sos small { font-size: 10pt; font-weight: 700; }
.note { font-size: 9pt; color: #64748B; margin: 0; }
'''

HEAD = '''<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><title>%s</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Plus+Jakarta+Sans:wght@700;800&display=swap">
<style>%s</style></head><body><main class="page">'''


def top(title, sub):
    return ('<header class="top"><div class="brand"><img src="../img/favicon.svg" alt="">CekKaki.my.id</div>'
            '<h1>%s</h1><p>%s</p></header>') % (title, sub)


def foot(qr, url, cta, sub):
    return ('<footer class="foot"><div class="qr">%s</div><div class="foot__text"><strong>%s</strong><span>%s</span>'
            '<span class="url">%s</span></div><div class="sos">%s<b>119</b><small>Darurat medis</small></div></footer>') % (
        qr, cta, sub, html.escape(url), ic('phone', 'ic') )


def poster1(url, qr):
    li = lambda items, icn='alert': ''.join('<li>%s<span>%s</span></li>' % (ic(icn), t) for t in items)
    return HEAD % ('Poster 1 — Kenali Tanda Bahaya Kaki Diabetes', CSS) + top(
        'Luka kecil di kaki diabetes<br>bisa berujung amputasi.',
        'Kaki penderita diabetes sering mati rasa — luka tidak terasa sakit. Periksa kaki setiap hari dan kenali warnanya:') + \
        '<section class="body">' + \
        '<div class="lvl merah"><div class="lvl__head"><strong>MERAH</strong><span>Segera ke IGD sekarang / telepon 119</span></div><div class="lvl__body"><ul>' + \
        li(['Nanah, cairan keruh, atau bau busuk', 'Kaki bengkak, merah, panas — makin meluas', 'Kulit atau jari menghitam / kebiruan', 'Demam atau menggigil']) + \
        '</ul><img src="../img/foto/selulitis.jpg" alt="Kaki bengkak merah karena infeksi"></div></div>' + \
        '<div class="lvl oranye"><div class="lvl__head"><strong>ORANYE</strong><span>Ke Puskesmas / RS dalam 24 jam</span></div><div class="lvl__body"><ul>' + \
        li(['<b>Luka terbuka apa pun</b> — lecet, borok, luka bolong, lepuh pecah', 'Walau kecil dan tidak sakit', 'Tutup dengan kasa steril, jangan diolesi ramuan']) + \
        '</ul></div></div>' + \
        '<div class="lvl kuning"><div class="lvl__head"><strong>KUNING</strong><span>Periksakan dalam 1 minggu</span></div><div class="lvl__body"><ul>' + \
        li(['Kesemutan, baal, atau rasa terbakar di kaki', 'Kapalan tebal, kulit pecah-pecah, lepuh', 'Bentuk kaki berubah, pernah luka/amputasi']) + \
        '</ul><img src="../img/foto/kalus.jpg" alt="Kapalan di telapak kaki"></div></div>' + \
        '<p class="note">Foto: cbinrva (CC BY-SA 4.0), Jmarchn (CC BY-SA 3.0), via Wikimedia Commons. Mengacu IWGDF 2023, PERKENI 2021, Kemenkes RI. Bukan alat diagnosis.</p>' + \
        '</section>' + foot(qr, url, 'Scan & cek kaki 3 menit', 'Gratis, tanpa login. Dapatkan warna hasil & langkah yang jelas.') + '</main></body></html>'


def poster2(url, qr):
    steps = [
        ('droplet', 'Cuci & keringkan', 'Air suam-suam kuku — cek suhu dengan <b>siku</b>, bukan kaki. Keringkan sela jari.'),
        ('eye', 'Periksa seluruh kaki', 'Telapak, tumit, sela jari. Pakai <b>cermin</b> atau minta bantuan keluarga.'),
        ('sparkles', 'Oles pelembap', 'Tipis di punggung & telapak kaki. <b>Jangan</b> di sela jari.'),
        ('scissors', 'Potong kuku lurus', 'Tidak terlalu pendek, kikir sudutnya. Kapalan jangan disilet.'),
        ('shoe', 'Selalu pakai alas kaki', 'Juga <b>di dalam rumah</b>. Cek bagian dalam sepatu sebelum dipakai.'),
        ('hospital', 'Kontrol rutin', 'Periksakan kaki ke Puskesmas minimal <b>1× setahun</b> — lebih sering bila berisiko.'),
    ]
    body = ''.join('<div class="step">%s<h3><span class="n">%d</span>%s</h3><p>%s</p></div>' % (ic(i, 'big'), k + 1, t, d) for k, (i, t, d) in enumerate(steps))
    return HEAD % ('Poster 2 — Cek Kaki Setiap Hari', CSS) + top(
        'Cek kaki setiap hari,<br>5 menit sebelum tidur.',
        'Kebiasaan kecil ini mencegah sebagian besar luka kaki diabetes.') + \
        '<section class="body"><div class="steps">' + body + '</div>' + \
        '<div class="banner"><strong>%s Temukan luka, nanah, bengkak merah, atau kulit menghitam?</strong><br>Jangan diobati sendiri — segera ke Puskesmas/IGD atau telepon 119.</div>' % ic('alert') + \
        '<p class="note">Mengacu IWGDF 2023, PERKENI 2021, Kemenkes RI. Bukan alat diagnosis.</p></section>' + \
        foot(qr, url, 'Scan: panduan & checklist harian', 'Tes mati rasa 1 menit, alas kaki aman, video dari rumah sakit.') + '</main></body></html>'


def poster3(url, qr):
    fa = [('cuci', 'Cuci tangan', 'Sabun & air mengalir, 20 detik.'),
          ('bilas', 'Bilas luka', 'Cairan infus NaCl 0,9% atau air matang dingin. Tanpa alkohol.'),
          ('keringkan', 'Keringkan sekitar', 'Tepuk kulit sekitar luka dengan kasa bersih.'),
          ('tutup', 'Tutup kasa steril', 'Plester di kulit sehat, tidak melingkar ketat.'),
          ('istirahat', 'Jangan menapak', 'Istirahatkan kaki, kurangi berjalan.'),
          ('faskes', 'Ke faskes ≤ 24 jam', 'Puskesmas/RS hari ini atau paling lambat besok.')]
    body = ''.join('<div class="step"><div data-fa="%s"></div><h3><span class="n">%d</span>%s</h3><p>%s</p></div>' % (a, k + 1, t, d) for k, (a, t, d) in enumerate(fa))
    dont = ''.join('<li>%s<span>%s</span></li>' % (ic('x'), t) for t in ['Salep sembarangan, kopi, pasta gigi, ramuan', 'Rendam air hangat / kompres panas', 'Pecahkan lepuh atau potong kulit sendiri', 'Bungkus plastik / perban ketat'])
    return HEAD % ('Poster 3 — Ada Luka di Kaki?', CSS) + top(
        'Ada luka di kaki?<br>Tutup, lalu bawa ke faskes.',
        'Pertolongan pertama untuk penderita diabetes — lakukan sambil bersiap ke Puskesmas atau rumah sakit.') + \
        '<section class="body"><div class="steps steps--3">' + body + '</div>' + \
        '<div class="banner"><strong>%s Jangan lakukan:</strong><ul>%s</ul></div>' % (ic('x'), dont) + \
        '<p class="note">Ada nanah, bau, kemerahan meluas, kulit menghitam, atau demam? Langsung ke IGD / telepon 119. Mengacu IWGDF 2023 & Kemenkes RI.</p></section>' + \
        foot(qr, url, 'Scan: panduan bergambar lengkap', 'Cari Puskesmas/RS terdekat langsung dari HP Anda.') + \
        '<script src="../js/ilustrasi.js"></script><script>document.querySelectorAll("[data-fa]").forEach(function(e){e.outerHTML=window.CekIlustrasi.faArt(e.getAttribute("data-fa"));});</script>' + \
        '<style>.steps--3{grid-template-columns:1fr 1fr 1fr;gap:3.5mm}.steps--3 .step{padding:2.5mm}.steps--3 svg.fa-art{margin-bottom:1.5mm}.steps--3 h3{font-size:12.5pt}.steps--3 p{font-size:11pt}</style>' + \
        '</main></body></html>'


def index_html(url):
    items = [('poster-1', 'Kenali Tanda Bahaya Kaki Diabetes', 'Warna MERAH/ORANYE/KUNING dan kapan harus ke faskes.'),
             ('poster-2', 'Cek Kaki Setiap Hari', '6 kebiasaan harian untuk mencegah luka.'),
             ('poster-3', 'Ada Luka di Kaki?', 'Pertolongan pertama menutup luka, bergambar.')]
    cards = ''.join('<li><a href="%s.html"><img src="%s.png" alt="Pratinjau %s" loading="lazy"></a><div><strong>%s</strong><p>%s</p>'
                    '<a href="%s.pdf" download>Unduh PDF (A4)</a> · <a href="%s.png" download>Unduh PNG</a> · <a href="%s.html">Buka</a></div></li>'
                    % (f, f, html.escape(t), html.escape(t), html.escape(d), f, f, f) for f, t, d in items)
    return ('<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            '<title>Poster CekKaki.my.id</title><style>body{font-family:Arial,sans-serif;margin:0;background:#F8FAFC;color:#0F172A}'
            '.w{max-width:1100px;margin:0 auto;padding:24px}h1{margin:0 0 6px}ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}'
            'li{background:#fff;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden}li img{width:100%%;display:block;border-bottom:1px solid #E2E8F0}'
            'li div{padding:12px 14px}a{color:#0F766E;font-weight:700}p{color:#475569}</style></head><body><div class="w">'
            '<p><a href="../../index.html">&larr; Kembali ke CekKaki.my.id</a></p><h1>Poster CekKaki.my.id</h1>'
            '<p>3 poster A4 siap cetak. Kode QR mengarah ke: <b>%s</b></p><ul>%s</ul>'
            '<p style="font-size:14px">Untuk mengganti alamat QR: <code>python alat/buat_poster.py --url https://alamat-anda/</code> lalu <code>node alat/render_poster.js</code>.</p>'
            '</div></body></html>') % (html.escape(url), cards)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default=DEFAULT_URL, help='Alamat publik web (diakhiri /)')
    a = ap.parse_args()
    url = a.url if a.url.endswith('/') else a.url + '/'
    os.makedirs(OUT, exist_ok=True)
    targets = [('poster-1', url + '#/cek-kaki', poster1), ('poster-2', url + '#/perawatan/harian', poster2), ('poster-3', url + '#/perawatan/luka', poster3)]
    for name, target, fn in targets:
        qr = qr_svg(target, 'qr-' + name + '.svg')
        with open(os.path.join(OUT, name + '.html'), 'w', encoding='utf-8') as f:
            f.write(fn(target, qr))
        print('dibuat', name, '->', target)
    with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(index_html(url))
    with open(os.path.join(OUT, 'poster.json'), 'w', encoding='utf-8') as f:
        json.dump({'url': url, 'poster': [t[0] for t in targets]}, f, indent=1)


if __name__ == '__main__':
    main()
