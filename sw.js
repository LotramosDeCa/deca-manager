// Service Worker — DeCA Manager
const CACHE_NAME = 'deca-manager-v5';
const ASSETS = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/js/supabase-config.js',
  '/js/auth.js',
  '/js/app.js',
  '/js/decas.js',
  '/js/clientes.js',
  '/js/flota.js',
  '/js/usuarios.js',
  '/manifest.json',
  '/icons/icon.svg'
];

// Install — precachear y activar inmediatamente
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate — borrar cachés antiguas y tomar control
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch — Network first, cache fallback
self.addEventListener('fetch', (e) => {
  // No cachear peticiones a Supabase ni extensiones del navegador
  if (e.request.url.includes('supabase')) return;
  if (!e.request.url.startsWith('http')) return;

  e.respondWith(
    fetch(e.request)
      .then(response => {
        // Solo cachear respuestas válidas
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(e.request))
  );
});
