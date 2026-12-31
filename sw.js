// Solo sirve para las páginas que andan sin señal: contar/, campo/ y camion/. No guarda ni toca ninguna otra pantalla del sistema.
const C = 'agro-contar', SIN = ['contar/', 'campo/', 'camion/'], url = p => new URL(p, self.registration.scope).href, RAIZ = new URL('./', self.registration.scope).pathname;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const guardada = p => caches.open(C).then(c => c.match(url(p)));
// sin señal, el sistema lleva a la última de estas páginas que se usó en el teléfono
const aviso = L => new Response(`<!DOCTYPE html><html lang="es-AR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin señal</title><body style="font:18px system-ui;padding:24px"><script>let i='';try{i=localStorage.getItem('agro_inicio')||''}catch{}const L=${JSON.stringify(L)};location.replace((L.includes(i+'/')?i+'/':L[0]))</script>`, { headers:{ 'Content-Type':'text/html; charset=utf-8' } });
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  const p = u.pathname.replace(/index\.html$/, ''), s = SIN.find(x => p === RAIZ + x);
  // una de estas páginas: abre la guardada y, si hay señal, la actualiza para la próxima
  if (s) {
    const nueva = fetch(url(s), { cache:'no-cache' }).then(async r => { if (r.ok) await (await caches.open(C)).put(url(s), r.clone()); return r });
    e.waitUntil(nueva.catch(() => {}));
    return e.respondWith(guardada(s).then(g => g || nueva));
  }
  // el sistema: siempre de internet
  if (p === RAIZ) e.respondWith(fetch(e.request).catch(async x => { const L = []; for (const q of SIN) if (await guardada(q)) L.push(q); if (L.length) return aviso(L); throw x }));
});
