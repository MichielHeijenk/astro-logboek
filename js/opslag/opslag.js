// Wat de rest van de app van de opslag mag weten: records bewaren, volgen en verwijderen, en foto's.

import { lees, leesAlles, sleutels, transactie } from './db.js';
import { client, dataPad, fotoPad, gekoppeld, rijItem, startSync, syncStraks } from './sync.js';
import { fotosVan } from '../model/opname.js';

// ---------- records

const volgers = new Set();
const kanaal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('astro-logboek') : null;

const meldLokaal = doc => {
  for (const v of volgers) if (!doc || doc.startsWith(v.verzameling + '/')) v.ververs();
};
function meld(doc) {
  meldLokaal(doc);
  kanaal?.postMessage(doc ?? null); // andere tabbladen
}
if (kanaal) kanaal.onmessage = e => meldLokaal(e.data);

/** Geeft nu en bij elke wijziging alle records van een verzameling, als [id, gegevens]. */
export function volg(verzameling, bijGegevens, bijFout) {
  const begin = verzameling + '/';
  let ronde = 0;
  const ververs = async () => {
    const deze = ++ronde;
    try {
      const alles = await leesAlles('docs', begin);
      if (deze === ronde) bijGegevens([...alles].map(([doc, data]) => [doc.slice(begin.length), data]));
    } catch (e) {
      bijFout?.(e);
    }
  };
  const volger = { verzameling, ververs };
  volgers.add(volger);
  ververs();
  return () => volgers.delete(volger);
}

/** Bewaart een record, bijvoorbeeld bewaar('opnames/abc', {...}). */
export async function bewaar(doc, data) {
  const kopie = { ...JSON.parse(JSON.stringify(data)), bijgewerkt: Date.now() };
  await transactie(['docs', 'rij'], 'readwrite', vak => {
    vak('docs').put(kopie, doc);
    vak('rij').put(rijItem('put'), dataPad(doc));
  });
  meld(doc);
  syncStraks();
}

export async function verwijder(doc) {
  await transactie(['docs', 'rij'], 'readwrite', vak => {
    vak('docs').delete(doc);
    vak('rij').put(rijItem('del'), dataPad(doc));
  });
  meld(doc);
  syncStraks();
}

/** Naam die veilig is als bestandsnaam. Catalogusnamen zoals M42 blijven gelijk. */
export function veiligeSleutel(naam) {
  if (/^[\w-]{1,60}$/.test(naam)) return naam;
  let som = 5381;
  for (const teken of naam) som = ((som * 33) ^ teken.codePointAt(0)) >>> 0;
  return naam.replace(/[^\w-]+/g, '_').slice(0, 40) + '-' + som.toString(36);
}

// ---------- foto's

const GELIJKTIJDIG = 5;
const OPNIEUW_NA = 180_000;
const adressen = new Map(); // id -> belofte van een object-URL
const bekend = new Map(); // id -> object-URL die al klaar is
const mislukt = new Map(); // id -> tijdstip van de laatste mislukking
let actief = 0;
const wachtrij = [];

async function metPlek(werk) {
  if (actief >= GELIJKTIJDIG) await new Promise(verder => wachtrij.push(verder));
  actief++;
  try {
    return await werk();
  } finally {
    actief--;
    wachtrij.shift()?.();
  }
}

/** De foto zelf: van dit apparaat, of anders uit GitHub. */
export async function haalFoto(id) {
  const hier = await lees('blobs', id);
  if (hier) return hier;
  if (!gekoppeld()) throw Error('deze foto staat niet op dit apparaat');
  if (Date.now() - (mislukt.get(id) ?? 0) < OPNIEUW_NA) throw Error('deze foto is nu niet op te halen');
  try {
    const ruw = await metPlek(() => client().leesBestand(fotoPad(id)));
    const foto = new Blob([ruw], { type: 'image/jpeg' });
    await transactie(['blobs'], 'readwrite', vak => vak('blobs').put(foto, id));
    mislukt.delete(id);
    return foto;
  } catch (e) {
    mislukt.set(id, Date.now());
    throw e;
  }
}
export const vergeetMislukteFotos = () => mislukt.clear();

/** Adres voor een <img>. Hetzelfde adres wordt hergebruikt zolang de pagina openstaat. */
export function fotoUrl(id) {
  if (!adressen.has(id)) {
    const adres = haalFoto(id).then(foto => {
      bekend.set(id, URL.createObjectURL(foto));
      return bekend.get(id);
    });
    adressen.set(id, adres);
    adres.catch(() => adressen.delete(id));
  }
  return adressen.get(id);
}

/** Het adres als de foto al is geladen, anders undefined. Voorkomt knipperen bij opnieuw tekenen. */
export const bekendAdres = id => bekend.get(id);

const nieuwFotoId = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');

export const isOpApparaat = async id => !!(await lees('blobs', id));

/** Bewaart een foto en geeft het id. Met een bestaand id wordt alleen aangevuld wat hier ontbreekt. */
export async function bewaarFoto(foto, id = nieuwFotoId()) {
  if (await isOpApparaat(id)) return id;
  await transactie(['blobs', 'rij'], 'readwrite', vak => {
    vak('blobs').put(foto, id);
    vak('rij').put(rijItem('put'), fotoPad(id));
  });
  mislukt.delete(id);
  syncStraks();
  return id;
}

/** Verwijdert foto's, behalve als een opname ze nog gebruikt. */
export async function wisFotos(ids) {
  const inGebruik = new Set([...(await leesAlles('docs', 'opnames/')).values()].flatMap(fotosVan));
  for (const id of ids) {
    if (!id || inGebruik.has(id)) continue;
    await transactie(['blobs', 'rij'], 'readwrite', vak => {
      vak('blobs').delete(id);
      vak('rij').put(rijItem('del'), fotoPad(id));
    });
    if (bekend.has(id)) URL.revokeObjectURL(bekend.get(id));
    bekend.delete(id);
    adressen.delete(id);
  }
  syncStraks();
}

// Foto's die pas weg mogen als "Ongedaan maken" niet meer kan. De lijst overleeft het sluiten van de app.
const LATER = 'foto-opruimen';
const leesLater = () => {
  try {
    return JSON.parse(localStorage.getItem(LATER)) || [];
  } catch {
    return [];
  }
};
const zetLater = ids => localStorage.setItem(LATER, JSON.stringify(ids));

export function wisFotosLater(ids) {
  const lijst = ids.filter(Boolean);
  const zonder = () => leesLater().filter(x => !lijst.includes(x));
  zetLater([...zonder(), ...lijst]);
  return {
    annuleer: () => zetLater(zonder()),
    async nu() {
      await wisFotos(lijst);
      zetLater(zonder());
    },
  };
}

/** Haalt kleine foto's alvast op, zodat de galerij ook zonder internet werkt. */
async function haalMiniaturen() {
  const hier = new Set(await sleutels('blobs'));
  const nodig = [...(await leesAlles('docs', 'opnames/')).values()]
    .map(o => o.thumb)
    .filter(id => id && !hier.has(id));
  await Promise.allSettled(nodig.map(haalFoto));
}

export async function startOpslag(bijStatus) {
  navigator.storage?.persist?.();
  const oud = leesLater();
  if (oud.length) {
    await wisFotos(oud);
    zetLater([]);
  }
  startSync({
    bijStatus(status) {
      bijStatus(status);
      if (status.klaar) haalMiniaturen();
    },
    bijWijziging: () => meld(),
  });
}
