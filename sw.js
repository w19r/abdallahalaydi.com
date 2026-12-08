// غيّر الرقم لما تغيّر قائمة الملفات الأساسية
const CACHE_NAME = 'abdallah-portfolio-v3';

// الملفات الأساسية اللي بتنحفظ من أول زيارة (لازم تكون كلها موجودة، وإلا التثبيت بيفشل)
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/404.html',
  '/scripts/app.js',
  '/scripts/render.js',
  '/data/content.json',
  '/styles/tokens.css',
  '/styles/base.css',
  '/styles/layout.css',
  '/styles/components.css',
  '/styles/skeleton.css',
  '/styles/case-study.css',
  '/styles/glass.css',
  '/assets/icons/favicon.svg',
  '/site.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// حذف الكاش القديم
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // بس طلبات GET من نفس الموقع (الـ Workers والصور الخارجية عندها كاش خاص فيها)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Network first: النسخة الجديدة دايماً، والكاش لما ينقطع النت
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // صفحة بدون نت ومش محفوظة: ارجع للصفحة الرئيسية
        if (request.mode === 'navigate') return caches.match('/');
        return Response.error();
      })
  );
});
