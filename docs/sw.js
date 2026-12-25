// Guarda o app no aparelho para abrir sem internet. Os dados do ponto não passam por aqui.
const CACHE = 'ponto-12';
const ARQ = ['./', 'app.js', 'calc.js', 'dados.js', 'desenhos.js', 'relatorio.js', 'fechamento.js', 'config.js', 'estilo.css', 'vendor/firebase-app.js', 'vendor/firebase-auth.js', 'vendor/firebase-firestore-lite.js', 'manifest.webmanifest', 'icone-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQ)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location).href;
  if (e.request.method !== 'GET' || !ARQ.some(a => new URL(a, base).href === u.href)) return;
  // Abre do cache na hora e atualiza por trás para a próxima abertura.
  const rede = fetch(e.request).then(async r => { if (r.ok) await (await caches.open(CACHE)).put(e.request, r.clone()); return r; });
  e.waitUntil(rede.catch(() => {}));
  e.respondWith(caches.match(e.request).then(c => c || rede));
});
