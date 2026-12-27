self.addEventListener('push', (event) => {
  let data = {
    title: 'How I Ate',
    body: 'Nuovo aggiornamento disponibile!',
    url: '/',
    actions: []
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch {
      data.body = event.data.text();
    }
  }

  const notificationOptions = {
      body: data.body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      // Solo le notifiche con lo stesso tag si sostituiscono, le altre restano tutte visibili
      tag: data.tag,
      renotify: Boolean(data.tag),
      requireInteraction: Boolean(data.requireInteraction),
      data: { url: data.url || '/' }
  };

  if (Array.isArray(data.actions) && data.actions.length) {
    notificationOptions.actions = data.actions.slice(0, 2);
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || 'How I Ate', notificationOptions),
      // Pallino sull'icona dell'app, dove supportato
      self.navigator.setAppBadge?.().catch(() => undefined)
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = event.action === 'review' ? '/restaurants' : (event.notification.data?.url || '/');
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    Promise.all([
      self.navigator.clearAppBadge?.().catch(() => undefined),
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
        // Se l'app è già aperta la si porta in primo piano sulla pagina giusta
        const client = clientList.find((c) => new URL(c.url).origin === self.location.origin);
        if (client) {
          client.postMessage({ type: 'navigate', url: targetPath });
          return client.focus();
        }
        return clients.openWindow?.(targetUrl);
      })
    ])
  );
});

// ─── Cache per le API dei ristoranti ────────────────────────────────────────
const API_CACHE = 'hia-api-v2';

// Pattern di URL da memorizzare (solo GET)
const CACHEABLE_PATTERNS = [
  /\/api\/restaurants\/[a-f0-9]{24}$/,          // GET /api/restaurants/:id
  /\/api\/reviews\/restaurant\/[a-f0-9]{24}$/,  // GET /api/reviews/restaurant/:id
];

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (!CACHEABLE_PATTERNS.some((p) => p.test(url.pathname))) return;

  // Strategia network-first con fallback sulla cache:
  // - Se la rete è disponibile → dati sempre freschi, cache aggiornata
  // - Se la rete fallisce (offline) → fallback sulla cache
  event.respondWith(
    caches.open(API_CACHE).then(async (cache) => {
      try {
        const res = await fetch(event.request);
        if (res.ok) cache.put(event.request.url, res.clone());
        return res;
      } catch {
        // Rete non disponibile: usa la cache come fallback offline
        const cached = await cache.match(event.request.url);
        return cached ?? new Response(JSON.stringify({ message: 'Offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    })
  );
});

// Attiva subito il SW senza aspettare il reload
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(
    Promise.all([
      clients.claim(),
      // Rimuovi versioni precedenti della cache API
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('hia-') && k !== API_CACHE)
            .map((k) => caches.delete(k))
        )
      ),
    ])
  )
);
