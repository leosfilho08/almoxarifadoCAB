/*
 * Service worker do GAP — o mínimo para o sistema poder ser instalado como aplicativo
 * e abrir mais rápido. NÃO guarda dados do sistema: tudo o que é /api, fotos e relatórios
 * vem sempre do servidor, para ninguém ver estoque desatualizado.
 *  - /assets/* (arquivos com hash no nome): cache primeiro
 *  - páginas: rede primeiro; sem rede, mostra a última tela guardada
 */
const VERSAO = 'gap-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api') || url.pathname.startsWith('/fotos') || url.pathname === '/cab-ca.crt' || url.pathname === '/instalar-certificado') return;

    if (url.pathname.startsWith('/assets/')) {
        e.respondWith(caches.open(VERSAO).then(async (c) => {
            const guardado = await c.match(req);
            if (guardado) return guardado;
            const nova = await fetch(req);
            if (nova.ok) c.put(req, nova.clone());
            return nova;
        }));
        return;
    }
    if (req.mode === 'navigate') {
        e.respondWith(fetch(req).then((nova) => {
            if (nova.ok) caches.open(VERSAO).then((c) => c.put('/', nova.clone()));
            return nova;
        }).catch(() => caches.match('/').then((r) => r || new Response('Sem conexão com o servidor do GAP.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
    }
});
