// Objectnamen herkennen en objecten zoeken.

import { CATALOGUS, OBJECT } from './catalogus.js';
import { afstand } from './sterrenkunde.js';

/** Andere namen voor een object uit de catalogus. */
const ALIAS = {
  NGC224: 'M31',
  NGC598: 'M33',
  NGC1976: 'M42',
  NGC884: 'NGC869',
  NGC2238: 'NGC2237',
  NGC2239: 'NGC2237',
  NGC2244: 'NGC2237',
  NGC6995: 'NGC6992',
  B33: 'IC434',
  C14: 'NGC869',
  C20: 'NGC7000',
  C33: 'NGC6992',
  C34: 'NGC6960',
  C49: 'NGC2237',
  'SH2-142': 'NGC7380',
};
const HOOGSTE_NUMMER = { M: 110, NGC: 7840, IC: 5386, C: 109 };

/** Schrijft een catalogusnaam op één manier: "m 042" en "M_42" worden "M42". Andere namen blijven staan. */
export function normaliseerNaam(tekst) {
  const s = String(tekst || '').trim();
  if (/^(unknown|onbekend)?$/i.test(s)) return '';
  const m = s.replace(/_/g, ' ').match(/^(M|NGC|IC|C|SH ?2|B|LDN|LBN|VDB)[\s-]*0*(\d+)([A-Z]?)\b/i);
  if (!m) return s;
  const soort = m[1].toUpperCase().replace(' ', '');
  if (+m[2] > (HOOGSTE_NUMMER[soort] ?? Infinity)) return s;
  const naam = soort + (soort === 'SH2' ? '-' : '') + m[2] + m[3].toUpperCase();
  return ALIAS[naam] || naam;
}

/** Tekst zonder spaties, leestekens, hoofdletters en accenten. */
export const plat = tekst =>
  String(tekst || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const INDEX = CATALOGUS.map(o => ({ id: o.id, naam: plat(o.naam), alles: plat(o.id + o.naam) }));

/** Zoekt objecten op nummer of (deel van de) naam. eigen: objectnamen uit het logboek. */
export function zoekObjecten(tekst, eigen = []) {
  const q = plat(tekst);
  if (!q) return [];
  const id = normaliseerNaam(tekst);
  if (OBJECT[id] || eigen.includes(id)) return [id];
  const gelijk = INDEX.filter(x => x.naam === q || x.alles === q);
  if (gelijk.length) return gelijk.map(x => x.id);
  if (q.length < 3) return [];
  return [
    ...INDEX.filter(x => x.naam.includes(q)).map(x => x.id),
    ...eigen.filter(o => !OBJECT[o] && plat(o).includes(q)),
  ];
}

/** Naam uit een invoerveld. Alleen een volledige naam telt, zodat "Zon" niet de Zonnebloem wordt. */
export function herkenObject(tekst) {
  const q = plat(tekst);
  const gelijk = q && INDEX.find(x => x.naam === q || x.alles === q);
  return gelijk ? gelijk.id : normaliseerNaam(tekst);
}

/** Dichtstbijzijnde catalogusobject binnen 0,7 graad, of ''. */
export function objectBij(ra, dec) {
  if (ra == null || dec == null) return '';
  let beste = null;
  for (const o of CATALOGUS) {
    const d = afstand(o, { ra, dec });
    if (d < 0.7 && (!beste || d < beste.d)) beste = { id: o.id, d };
  }
  return beste?.id || '';
}

/** Object uit een bestandsnaam zoals IC405_bewerkt.jpg of orionnevel.png, of ''. */
export function objectUitBestandsnaam(bestand) {
  for (const m of bestand.matchAll(/(?:^|[^a-z])(M|NGC|IC|SH ?2)[\s_-]*0*(\d{1,4})(?!\d)/gi)) {
    const id = normaliseerNaam(m[1] + ' ' + m[2]);
    if (/^(M|NGC|IC|SH2-)\d+$/.test(id)) return id;
  }
  const q = plat(bestand);
  return INDEX.find(x => x.naam && q.includes(x.naam))?.id || '';
}
