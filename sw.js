// Service worker Findz Music. Naikkan angka VERSION kalau file aplikasi diubah.
const VERSION = 'findz-music-v1';
const FONTS = 'findz-music-fonts';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

// Simpan kerangka aplikasi. File yang belum ada (misalnya ikon) dilewati,
// supaya instalasi tidak gagal total.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

// Hapus cache Findz Music versi lama (cache aplikasi lain di alamat yang sama tidak disentuh).
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('findz-music-') && k !== VERSION && k !== FONTS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Audio/video diputar lewat Range request: biarkan browser yang menangani langsung.
  if (req.headers.has('range')) return;
  const url = new URL(req.url);

  // Font Google: pakai cache dulu supaya tampilan tetap rapi saat offline, lalu perbarui di latar belakang.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const cache = await caches.open(FONTS);
      const hit = await cache.match(req);
      const net = fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || Response.error();
    })());
    return;
  }

  // Server lain (API musik, lirik, cover, audio) tidak disentuh.
  if (url.origin !== location.origin) return;

  // File aplikasi: ambil dari internet dulu (selalu terbaru). Kalau lambat (4 detik) atau offline, pakai cache.
  e.respondWith((async () => {
    try {
      const res = await Promise.race([
        fetch(req),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 4000))
      ]);
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then(c => c.put(req, copy))); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});
