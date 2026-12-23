/* K-Verify PWA 서비스워커 — k-verify-v13-0
   앱 껍데기(HTML·매니페스트·아이콘·오프라인 계산 모듈)만 캐시해 오프라인 설치를 지원합니다.
   AI 비전 API(generativelanguage.googleapis.com, api.openai.com)와 그 밖의 다른 출처 요청은
   가로채지 않고 그대로 네트워크로 보냅니다(사용자 API 키와 사진이 캐시에 남지 않음). */
const CACHE_NAME = "k-verify-v13-0";
const PRECACHE = [
  "./",
  "./index.html",
  "./tax-refund.js?v=13.0",
  "./price-gap.js?v=13.0",
  "./data/curated.js?v=13.0",
  "./manifest.webmanifest?v=13.0",
  "./icon-192.png?v=13.0",
  "./icon-512.png?v=13.0",
  "./apple-touch-icon.png?v=13.0",
  "./favicon.png?v=13.0"
];
const BYPASS_HOSTS = ["generativelanguage.googleapis.com", "api.openai.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  // AI API·다른 출처 요청은 서비스워커가 가로채지 않고 네트워크로 직접 통과
  if (BYPASS_HOSTS.indexOf(url.hostname) >= 0 || url.origin !== self.location.origin) return;

  // 화면 이동(navigation): 네트워크 우선, 실패하면 캐시된 index.html (오프라인 동작)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match("./index.html").then((hit) => hit || caches.match("./")))
    );
    return;
  }

  // 같은 출처 정적 자산: 캐시 우선, 없으면 네트워크 후 캐시 저장
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
