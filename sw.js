// Service Worker — DeCA Manager
const CACHE_NAME = 'deca-manager-v13';
const ASSETS = [
  '/',
  '/index.html',
  '/deca.html',
  '/css/styles.css',
  '/js/supabase-config.js',
  '/js/auth.js',
  '/js/app.js',
  '/js/decas.js',
  '/js/clientes.js',
  '/js/flota.js',
  '/js/usuarios.js',
  '/js/municipios-es.js',
  '/manifest.json',
  '/icons/icon.svg',
  '/offline.html'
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

// Fetch — Solo interceptar archivos propios (mismo origen)
// Los CDN externos (jsdelivr, googleapis, etc.) pasan directo sin tocar
self.addEventListener('fetch', (e) => {
  // Solo manejar peticiones del mismo origen
  if (!e.request.url.startsWith(self.location.origin)) return;
  // No cachear peticiones a Supabase
  if (e.request.url.includes('supabase')) return;

  e.respondWith(
    fetch(e.request)
      .then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(e.request).then(cached => {
        if (cached) return cached;
        // Para navegación (páginas), mostrar offline.html
        if (e.request.mode === 'navigate') return caches.match('/offline.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }))
  );
});
