// Service worker : l'appli marche hors connexion et se met à jour proprement.
const VERSION = 'kq-v1a-1';
const APP_FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/app-input.js',
  'js/ui/dom.js', 'js/ui/screens.js', 'js/ui/mission.js', 'js/ui/keyboard.js', 'js/ui/lane.js', 'js/ui/setup.js', 'js/ui/onboarding.js', 'js/ui/scope.js',
  'js/input/bus.js', 'js/input/midi.js', 'js/input/qwerty.js', 'js/input/calib-math.js',
  'js/audio/engine.js', 'js/audio/synth.js', 'js/audio/beat.js', 'js/audio/calibration.js',
  'js/music/notes.js',
  'js/game/progress.js', 'js/game/session.js', 'js/game/scoring.js', 'js/content/worlds.js', 'js/sync/store.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP_FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Firebase temps réel : jamais en cache.
  if (url.hostname.endsWith('firebaseio.com') || url.hostname.endsWith('googleapis.com')) return;
  if (url.hostname === 'www.gstatic.com') {
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok || res.type === 'opaque') c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Réseau d'abord (toujours la dernière version), cache seulement hors connexion.
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(e.request, { cache: 'no-cache' });
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      return hit || (e.request.mode === 'navigate' ? cache.match('index.html') : Response.error());
    }
  })());
});
