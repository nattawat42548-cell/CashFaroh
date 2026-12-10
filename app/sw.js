/* Service Worker: ทำให้แอปเปิดได้แม้ไม่มีเน็ต (offline) และติดตั้งเป็นแอปได้
 * เมื่อแก้ไฟล์ในแอป ให้เปลี่ยนเลขเวอร์ชันด้านล่าง เพื่อให้มือถือโหลดของใหม่ */
const CACHE = 'cashfaroh-v139';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './js/config.js', './js/engine.js', './js/data.js', './js/classroom.js', './js/vocab.js', './js/productlearn.js', './js/coach.js', './js/guide.js', './js/app.js',
  './icons/logo.svg', './icons/icon-192.png', './icons/icon-512.png', './img/sphinx-cut.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// ไฟล์ของแอป: ใช้เน็ตก่อน ถ้าไม่มีเน็ตใช้ของใน cache · ฟอนต์: ใช้ cache ก่อน
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname.includes('fonts.g')) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res;
    })));
    return;
  }
  if (url.pathname.startsWith('/media/')) return; // คลิปจากทีม: โหลดจากเน็ตเมื่อกดดูเท่านั้น ไม่เก็บใน cache (ไฟล์ใหญ่ + คำขอแบบ Range)
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return; // คำขอไปเซิร์ฟเวอร์ไม่ผ่าน cache (ต้องได้ข้อมูลสด)
  e.respondWith(fetch(e.request).then((res) => {
    const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
