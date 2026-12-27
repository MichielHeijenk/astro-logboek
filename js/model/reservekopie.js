// Meenemen en terugzetten: JSON, CSV en een volledige reservekopie met foto's.

import { OBJECT } from '../hemel/catalogus.js';
import { normaliseerNaam, objectBij } from '../hemel/objecten.js';
import { geldigeHorizon } from '../hemel/sterrenkunde.js';
import { naarDataUrl, vanDataUrl } from '../beeld/foto.js';
import { bewaar, bewaarFoto, haalFoto, isOpApparaat } from '../opslag/opslag.js';
import { fotosVan, herstelTijd, isDubbel, uitImport } from './opname.js';
import { bewaarDoel, staat, wisselWens } from './staat.js';

/** Een deel van de reservekopie blijft ruim onder de grootste tekst die een browser kan inlezen. */
const GROOTSTE_DEEL = 200e6;

const gegevens = () => {
  const { horizon, ...locatie } = staat.plek;
  return {
    versie: 2,
    opnames: staat.opnames,
    wensen: [...staat.wensen],
    doelen: Object.fromEntries(staat.doelen),
    ...(staat.plekIngesteld ? { locatie } : {}),
    ...(horizon ? { horizon } : {}),
  };
};

export const alsJson = () => new Blob([JSON.stringify(gegevens(), null, 1)], { type: 'application/json' });

const KOLOMMEN = [
  'obj',
  'start',
  'totaal',
  'aantal',
  'exp',
  'filter',
  'plek',
  'bortle',
  'ra',
  'dec',
  'temp',
  'gain',
  'ster',
  'bewerking',
  'notitie',
  'bestand',
];

function csvVeld(o, kolom) {
  let v = o[kolom] ?? '';
  if (kolom === 'start' && v) v = new Date(v).toISOString();
  else if (typeof v === 'number') v = String(v).replace('.', ',');
  // een tekst die met = begint zou in een spreadsheet als formule worden uitgevoerd
  else if (/^[=+\-@]/.test(v)) v = "'" + v;
  return '"' + String(v).replace(/"/g, '""') + '"';
}

export function alsCsv() {
  const regels = staat.opnames.map(o => KOLOMMEN.map(k => csvVeld(o, k)).join(';'));
  return new Blob(['\ufeff' + [KOLOMMEN.join(';'), ...regels].join('\r\n')], { type: 'text/csv' });
}

/** Volledige kopie, zo nodig in delen. Elk deel is los te importeren. Roept lever(blob, nummer) aan per deel. */
export async function maakReservekopie({ voortgang, lever, grootsteDeel = GROOTSTE_DEEL }) {
  const ids = [...new Set(staat.opnames.flatMap(fotosVan))];
  const begin = JSON.stringify(gegevens()).slice(0, -1) + ',"fotos":{';
  let stukken = [];
  let grootte = 0;
  let deel = 0;
  let gemist = 0;
  const rondAf = () => {
    lever(new Blob([begin, ...stukken, '}}'], { type: 'application/json' }), ++deel);
    stukken = [];
    grootte = 0;
  };
  for (const [i, id] of ids.entries()) {
    voortgang(i + 1, ids.length);
    try {
      const stuk = `${JSON.stringify(id)}:${JSON.stringify(await naarDataUrl(await haalFoto(id)))}`;
      if (stukken.length && grootte + stuk.length > grootsteDeel) rondAf();
      stukken.push(new Blob([(stukken.length ? ',' : '') + stuk])); // als Blob, zodat het niet in het geheugen blijft
      grootte += stuk.length;
    } catch {
      gemist++;
    }
  }
  rondAf();
  return { delen: deel, gemist };
}

/**
 * Leest een export, reservekopie, horizonbestand of het bestand van seestar_scan.py.
 * Wat er al staat blijft ongewijzigd; alleen ontbrekende foto's worden aangevuld.
 */
export async function importeer(tekst, voortgang = () => {}) {
  const d = JSON.parse(tekst);
  const horizon = geldigeHorizon(d?.horizon);
  if (!Array.isArray(d?.opnames)) {
    if (!horizon) throw Error('dit bestand bevat geen opnames');
    await bewaar('instellingen/horizon', { graden: horizon });
    return { alleenHorizon: true };
  }

  const bekend = new Map(staat.opnames.map(o => [o.id, o]));
  const uitkomst = { nieuw: 0, overgeslagen: 0, fotos: 0, mislukt: 0 };
  const zetFotos = async o => {
    for (const id of fotosVan(o)) {
      const foto = d.fotos && Object.hasOwn(d.fotos, id) && vanDataUrl(d.fotos[id]);
      if (!foto || (await isOpApparaat(id))) continue;
      await bewaarFoto(foto, id);
      uitkomst.fotos++;
    }
  };
  for (const [i, ruw] of d.opnames.entries()) {
    try {
      let o = uitImport(ruw);
      if (o) {
        o = herstelTijd({ ...o, obj: normaliseerNaam(o.obj) || objectBij(o.ra, o.dec) });
        o.plek ||= staat.plek.naam;
      }
      if (!o?.obj) {
        uitkomst.mislukt++;
      } else if (bekend.has(o.id)) {
        uitkomst.overgeslagen++;
        await zetFotos(bekend.get(o.id));
      } else if (isDubbel(o, [...bekend.values()])) {
        uitkomst.overgeslagen++;
      } else {
        await zetFotos(o);
        await bewaar('opnames/' + o.id, o);
        bekend.set(o.id, o);
        uitkomst.nieuw++;
      }
    } catch {
      uitkomst.mislukt++;
    }
    voortgang(i + 1, d.opnames.length);
  }

  // instellingen uit een oude kopie mogen de huidige niet overschrijven
  if (horizon && !staat.plek.horizon) await bewaar('instellingen/horizon', { graden: horizon });
  const { naam, lat, lon } = d.locatie || {};
  if (!staat.plekIngesteld && naam && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    await bewaar('instellingen/locatie', { naam: String(naam).slice(0, 200), lat: +lat, lon: +lon });
  }
  for (const [id, uren] of Object.entries(d.doelen || {})) {
    if (id.length <= 100 && uren > 0 && uren <= 200 && !staat.doelen.has(id)) await bewaarDoel(id, +uren);
  }
  for (const id of Array.isArray(d.wensen) ? d.wensen : []) {
    if (OBJECT[id] && !staat.wensen.has(id)) await wisselWens(id);
  }
  return uitkomst;
}
