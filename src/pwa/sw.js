// 離線快取。遊戲是單一檔案，載入後就不再需要伺服器，所以新版可以直接換掉快取，下次開啟生效。
const NAME = 'worldkiln-' + '@version', FILES = ['@files'], SOUNDS = ['@sounds'];
// 音檔只留這個瀏覽器讀得了的那一種；抓不到不影響安裝，遊戲會改用合成音
const ext = '.' + new URL(self.location).searchParams.get('a'), sounds = c => Promise.allSettled(SOUNDS.filter(f => f.endsWith(ext)).map(f => c.add(new Request(f, { cache: 'no-cache' }))));
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))).then(() => sounds(c))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('worldkiln-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 開頁面一律給快取裡的遊戲；音檔等其他檔案先找快取，沒有才連網路。安裝時漏抓的音檔，這時補存起來
  const keep = q => { if (q.status === 200 && u.pathname.includes('/sfx/')) { const k = q.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(e.request, k)).catch(() => {})); } return q; };
  e.respondWith(caches.open(NAME).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request).then(keep)));
});
