// Van FITS-header en bestandsnaam naar de velden van een opname.

import { normaliseerNaam, objectBij } from '../hemel/objecten.js';
import { herstelTijd } from './opname.js';

const DAG = 86_400_000;
const vanJuliaans = jd => Math.round((jd - 2440587.5) * DAG);
const opTweeDecimalen = x => (x == null ? null : Math.round(x * 100) / 100); // niet preciezer dan nodig

/** DATE-OBS is in UTC, ook als dat er niet bij staat. */
export function leesTijd(tekst) {
  let d = String(tekst || '').trim();
  if (d && !/Z|T.*[+-]\d\d:?\d\d$/.test(d)) d += d.includes('T') ? 'Z' : 'T00:00:00Z';
  const t = Date.parse(d.replace(/(\.\d{3})\d+/, '$1'));
  return isFinite(t) ? t : null;
}

export function uitHeader(header, bestand = '') {
  const getal = (...sleutels) => sleutels.map(k => parseFloat(header[k])).find(isFinite) ?? null;
  const [, naamAantal, naamObject, naamSeconden] =
    bestand.match(/(?:Stacked|Mosaic)_(\d+)_(.+?)_([\d.]+)s/i) || [];

  const ra = getal('RA', 'CRVAL1');
  const dec = getal('DEC', 'CRVAL2');
  const genoemd = normaliseerNaam(header.OBJECT || naamObject);
  const obj = genoemd || objectBij(ra, dec);
  const exp = getal('EXPTIME', 'EXPOSURE') ?? (+naamSeconden || null);
  const aantal = getal('STACKCNT') ?? (+naamAantal || 1);
  const totaal = getal('LIVETIME') ?? (exp ? exp * aantal : null);

  // Siril bewaart begin en einde (Juliaanse dag); de Seestar-app alleen het tijdstip waarop de stapel klaar was
  const begin = getal('EXPSTART');
  const einde = getal('EXPEND');
  const isSiril = begin > 2.4e6 && einde > begin && begin % 1 && einde % 1 && einde - begin < 30;
  const tijd = isSiril
    ? { start: vanJuliaans(begin), eind: vanJuliaans(einde) }
    : herstelTijd({ start: leesTijd(header['DATE-OBS']), totaal, bestand });

  return {
    obj,
    geraden: !genoemd && !!obj,
    /** Eén losse opname, geen stapel. */
    los: header.STACKCNT == null && !naamAantal,
    ra,
    dec,
    exp,
    aantal,
    totaal,
    start: tijd.start,
    eind: tijd.eind ?? null,
    geschat: !!tijd.geschat,
    filter: String(header.FILTER || '').trim(),
    lat: opTweeDecimalen(getal('SITELAT')),
    lon: opTweeDecimalen(getal('SITELONG')),
    temp: getal('CCD-TEMP'),
    gain: getal('GAIN'),
    toestel: String(header.INSTRUME || header.TELESCOP || '').trim(),
  };
}
