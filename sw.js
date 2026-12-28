// Bewaart de app op het apparaat, zodat hij ook zonder internet opent. Je gegevens lopen hier niet langs.
// Elke versie staat in zijn geheel in een eigen cache, zodat oude en nieuwe bestanden nooit door elkaar lopen.

// Deze twee regels worden bijgewerkt door scripts/versie.py.
const VERSIE = 19;
const BESTANDEN = [
  'icoon-192.png',
  'icoon-512.png',
  'index.html',
  'manifest.webmanifest',
  'stijl.css',
  'js/basis/acties.js',
  'js/basis/dom.js',
  'js/basis/iconen.js',
  'js/basis/tekst.js',
  'js/basis/zoomvlak.js',
  'js/beeld/fits.js',
  'js/beeld/foto.js',
  'js/beeld/tiff.js',
  'js/hemel/catalogus.js',
  'js/hemel/objecten.js',
  'js/hemel/objectkennis.js',
  'js/hemel/sterrenkunde.js',
  'js/main.js',
  'js/model/bewerking.js',
  'js/model/opname.js',
  'js/model/reservekopie.js',
  'js/model/staat.js',
  'js/model/uitheader.js',
  'js/nachtstand.js',
  'js/opslag/db.js',
  'js/opslag/github.js',
  'js/opslag/opslag.js',
  'js/opslag/sync.js',
  'js/plan/advies.js',
  'js/plan/nachten.js',
  'js/plan/telescoop.js',
  'js/plan/weer.js',
  'js/schermen/beheer.js',
  'js/schermen/doel.js',
  'js/schermen/formulier.js',
  'js/schermen/fotoviewer.js',
  'js/schermen/kaart.js',
  'js/schermen/kaarttekening.js',
  'js/schermen/logboek.js',
  'js/schermen/nachtband.js',
  'js/schermen/nachtpaneel.js',
  'js/schermen/nachtplan.js',
  'js/schermen/object.js',
  'js/schermen/onderdelen.js',
  'js/schermen/toevoegen.js',
  'js/schermen/voortgang.js',
  'js/updates.js',
  'js/versie.js',
];

const CACHE = 'astro-app-v' + VERSIE;
const LETTERS = 'astro-letters';

addEventListener('install', e => {
  const verzoeken = ['./', ...BESTANDEN].map(pad => new Request(pad, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll(verzoeken)));
});

addEventListener('message', e => {
  if (e.data === 'activeer') skipWaiting();
});

addEventListener('activate', e => {
  const ruimOp = async () => {
    for (const naam of await caches.keys()) {
      if (naam.startsWith('astro-app-') && naam !== CACHE) await caches.delete(naam);
    }
    await clients.claim();
  };
  e.waitUntil(ruimOp());
});

async function vanApp(verzoek) {
  const cache = await caches.open(CACHE);
  const bewaard = await cache.match(verzoek.mode === 'navigate' ? './' : verzoek, { ignoreSearch: true });
  return bewaard || fetch(verzoek);
}

async function letter(verzoek) {
  const cache = await caches.open(LETTERS);
  const bewaard = await cache.match(verzoek);
  if (bewaard) return bewaard;
  const antwoord = await fetch(verzoek);
  if (antwoord.ok || antwoord.type === 'opaque') cache.put(verzoek, antwoord.clone());
  return antwoord;
}

addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const { origin, host } = new URL(e.request.url);
  if (origin === location.origin) e.respondWith(vanApp(e.request));
  else if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') e.respondWith(letter(e.request));
});
