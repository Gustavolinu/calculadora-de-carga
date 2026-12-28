// Guarda o app inteiro no aparelho e responde sempre de lá: é o que faz abrir sem internet.
// A cada mudança em qualquer arquivo do app, suba o número da VERSAO.
const VERSAO = 'carga-8';
// Os leitores de PDF e foto (pasta leitura/, uns 7 MB) ficam em outra gaveta, aberta por documento.js, e sobrevivem à troca de versão.
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'contas.js', 'leitor.js', 'documento.js', 'app.js', 'manifest.webmanifest',
  'fontes/b612-latin-400-normal.woff2', 'fontes/b612-latin-700-normal.woff2', 'fontes/DSEG7Classic-Bold.woff2',
  'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png'];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('carga-') && k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then((c) => c.match(e.request, { ignoreSearch: true })
    .then((r) => r || caches.match(e.request, { ignoreSearch: true })).then((r) => r || (e.request.mode === 'navigate' ? c.match('index.html') : null) || fetch(e.request))));
});
