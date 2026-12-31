// Solo sirve para «Contar sin señal». No guarda ni toca ninguna otra pantalla del sistema.
const C = 'agro-contar', P = new URL('contar/', self.registration.scope).href, RAIZ = new URL('./', self.registration.scope).pathname;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const guardada = () => caches.open(C).then(c => c.match(P));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  const p = u.pathname.replace(/index\.html$/, '');
  // la planilla: abre la guardada y, si hay señal, la actualiza para la próxima
  if (p === RAIZ + 'contar/') {
    const nueva = fetch(P, { cache:'no-cache' }).then(async r => { if (r.ok) await (await caches.open(C)).put(P, r.clone()); return r });
    e.waitUntil(nueva.catch(() => {}));
    return e.respondWith(guardada().then(g => g || nueva));
  }
  // el sistema: siempre de internet. Sin señal, abre la planilla en lugar del error del navegador
  if (p === RAIZ) e.respondWith(fetch(e.request).catch(async x => { const g = await guardada(); if (g) return g; throw x }));
});
