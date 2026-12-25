// 離線快取。每一版的檔案放在自己的快取裡；檔名（錄音是 ?v=）帶內容雜湊，沒變過的直接從上一版搬過來，只下載變過的。
const NAME = 'worldkiln-' + '@version', HASHED = ['@hashed'], FILES = ['@files'], MODELS = ['@models'], SOUNDS = ['@sounds'];
// 音檔只留這個瀏覽器讀得了的那一種；抓不到不影響安裝，遊戲會改用合成音
const ext = '.' + new URL(self.location).searchParams.get('a') + '?';
const reuse = async (c, f) => { const old = await caches.match(f); return old ? c.put(f, old) : c.add(new Request(f, { cache: 'no-cache' })); };
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME);
  await Promise.all([...HASHED.map(f => reuse(c, f)), c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))]);
  await Promise.allSettled(MODELS.map(f => reuse(c, f)));
  await Promise.allSettled(SOUNDS.filter(f => f.includes(ext)).map(f => reuse(c, f)));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// 舊版的快取等到「用新版開頁面」時才清：還開著的舊頁面隨時可能要拿它自己那一版的檔案
// 新版正在裝、或已經接手時，舊的這支不能清：會把新版剛存好的檔案刪掉，之後斷網就打不開
const clean = async () => { const r = self.registration; if (r.installing || r.waiting || self.serviceWorker && self.serviceWorker.state !== 'activated') return; for (const n of await caches.keys()) if (n.startsWith('worldkiln-') && n !== NAME) await caches.delete(n); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/music/')) return; // 配樂邊播邊抓，交給瀏覽器
  e.respondWith((async () => {
    const c = await caches.open(NAME), q = { ignoreSearch: true };
    if (page) e.waitUntil(clean());
    const hit = await c.match(page ? './' : e.request, q) || (page ? null : await caches.match(e.request, q));
    if (hit) return hit;
    const r = await fetch(e.request);
    // 安裝時漏抓的音檔與模型，這時補存起來
    if (r.status === 200 && /\/(sfx|models)\//.test(u.pathname)) { const k = r.clone(); e.waitUntil(c.put(e.request, k).catch(() => {})); }
    return r;
  })());
});
