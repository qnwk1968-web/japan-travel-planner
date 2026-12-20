const CACHE = 'japan-planner-v56';
const ASSETS = [
  '/japan-travel-planner/',
  '/japan-travel-planner/index.html',
];
const NET_TIMEOUT_MS = 3500;   // 연결은 됐는데 응답이 없을 때(로밍·터널) 이 시간 뒤 저장본으로 넘어간다

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// 네트워크 우선 (HTML/JS) + 캐시 fallback (오프라인 대응)
// 정적 외부 리소스(api 등)는 통과
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 동일 출처(앱 자체 파일)만 캐시 관리, 외부 API는 그대로 통과
  if (url.origin !== self.location.origin) return;

  const fromCache = () => caches.match(req, { ignoreSearch: req.mode === 'navigate' })
    .then(cached => cached || (req.mode === 'navigate' ? caches.match('/japan-travel-planner/') : undefined));

  const fromNet = fetch(req).then(res => {
    // 정상 응답만 저장한다 (404·500 화면이 저장본을 덮지 않게)
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
    }
    return res;
  });

  e.respondWith(
    new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done && r) { done = true; resolve(r); } };
      // 시간 안에 응답이 없으면 저장본을 먼저 내보낸다 (저장본이 없으면 네트워크를 계속 기다린다)
      const timer = setTimeout(() => { fromCache().then(finish); }, NET_TIMEOUT_MS);
      fromNet.then(res => { clearTimeout(timer); finish(res); })
        .catch(() => {
          clearTimeout(timer);
          fromCache().then(r => { if (r) finish(r); else if (!done) { done = true; resolve(Response.error()); } });
        });
    })
  );
});
