/* Service worker: permite uso offline quando o app é servido via http(s) */
const CACHE = 'gestao-rotina-v12';
/* Arquivos guardados para usar sem internet. Precisa bater com os <script> do index.html (tests/iphone.test.js confere). */
const FILES = [
  './', './index.html', './css/styles.css', './fonts/geist.woff2', './fonts/bricolage-grotesque.woff2', './icon.svg',
  './icon-180.png', './icon-512.png', './manifest.webmanifest', './js/utils.js', './js/store.js', './js/ui.js',
  './js/cloud.js', './js/native.js', './js/transfer.js', './js/lembretes.js', './js/ia.js', './js/google.js', './js/drive.js', './js/copias.js',
  './js/fire.js', './js/gcal.js', './js/emails.js', './js/gmail.js', './js/calendar.js', './js/relogio.js', './js/widget.js', './js/views/dashboard.js', './js/views/agenda.js', './js/views/imprevistos.js', './js/views/mensal.js',
  './js/views/reunioes.js', './js/views/feedbacks.js', './js/gravador.js', './js/pacote.js', './js/voz.js', './js/views/tarefas.js', './js/views/config.js', './js/views/guia.js',
  './js/captura.js', './js/externa.js', './js/caixa.js', './js/replan.js', './js/app.js'];
/* Um arquivo que falhe não impede os outros de ficarem guardados */
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(FILES.map(f => c.add(f))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
/* Rede primeiro (sempre a versão mais nova), cache como reserva offline.
   Respostas das contas do Google (Gmail, Calendar, Drive, Firestore) ficam de fora: são dados da pessoa, e uma cópia velha passaria por nova sem internet */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.headers.has('authorization') || /\.googleapis\.com$/.test(new URL(e.request.url).hostname)) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
/* Toque no aviso (lembretes no navegador): volta para o app */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
