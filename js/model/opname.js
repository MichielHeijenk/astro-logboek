// Het record van een opname. Alle velden zijn optioneel, zodat oude records altijd leesbaar blijven.
//   id, obj                    object, bijvoorbeeld "M42"
//   start, eind, geschat       tijden in ms; geschat = begintijd berekend uit de belichting
//   exp, aantal, totaal        seconden per opname, aantal, totaal in seconden
//   filter, temp, gain, toestel, telescoop, ra, dec, lat, lon, plek, bortle, bestand
//   foto, thumb                de foto die je ziet; ruw, ruwThumb = origineel; versies = eerdere bewerkingen
//   samen                      aantal nachten als dit een samengevoegde foto is; telt niet mee in de belichting
//   ster, bewerking, notitie, bewerkt, gemaakt, bijgewerkt

export const FOTOVELDEN = ['foto', 'thumb', 'ruw', 'ruwThumb'];
const GETALLEN = [
  'start',
  'eind',
  'exp',
  'aantal',
  'totaal',
  'ra',
  'dec',
  'lat',
  'lon',
  'temp',
  'gain',
  'bortle',
];
GETALLEN.push('ster', 'gemaakt', 'bijgewerkt');
const TEKSTEN = ['obj', 'filter', 'plek', 'bewerking', 'notitie', 'toestel', 'telescoop', 'bestand'];

export const nieuwId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Alle foto-id's waar een opname naar verwijst. */
export const fotosVan = o =>
  [...FOTOVELDEN.map(k => o[k]), ...(o.versies || []).flatMap(v => [v.foto, v.thumb])].filter(Boolean);

/** Een stapel uit de Seestar-app kent alleen de eindtijd: schat het begin uit de belichting. */
export function herstelTijd(o) {
  const isStapel = /^(DSO_)?(Stacked|Mosaic)_/i.test(o.bestand || '');
  if (o.eind != null || !o.start || !(o.totaal > 0) || !isStapel) return o;
  return { ...o, start: o.start - o.totaal * 1000, eind: o.start, geschat: true };
}

/** Maakt een opgeslagen record klaar voor gebruik. */
export const normaliseer = (id, data) => herstelTijd({ ...data, id, obj: String(data?.obj || 'Onbekend') });

/** Zonder samengevoegde foto's: die gebruiken belichting die al bij de losse opnames is geteld. */
export const losseOpnames = opnames => opnames.filter(o => !o.samen);

/** Maakt van een eerdere versie de hoofdfoto. De huidige foto neemt zijn plek in; er gaat niets weg. */
export function metHoofdfoto(o, nr) {
  const gekozen = o.versies?.[nr];
  if (!gekozen?.foto) return o;
  const versies = o.versies.map((v, i) => (i === nr ? { ...v, foto: o.foto, thumb: o.thumb } : v));
  return { ...o, foto: gekozen.foto, thumb: gekozen.thumb || gekozen.foto, versies };
}

/** Eindtijd, ook als die niet is vastgelegd. */
export const eindVan = o => o.eind || (o.start ? o.start + (o.totaal || 0) * 1000 : null);

export const isDubbel = (nieuw, bestaande) =>
  bestaande.some(
    o =>
      (o.bestand && o.bestand === nieuw.bestand && o.start === nieuw.start) ||
      (o.obj === nieuw.obj &&
        o.start &&
        nieuw.start &&
        Math.abs(o.start - nieuw.start) < 60_000 &&
        o.aantal === nieuw.aantal),
  );

const alsGetal = x => (typeof x === 'number' && isFinite(x) ? x : null);
const alsFotoId = x => (typeof x === 'string' && /^[\w-]{1,80}$/.test(x) ? x : null);

/** Controleert een record uit een bestand. Onbekende eenvoudige velden blijven staan voor latere versies. */
export function uitImport(ruw) {
  if (!ruw || typeof ruw !== 'object') return null;
  const o = {};
  for (const [k, x] of Object.entries(ruw)) {
    if (!/^\w{1,40}$/.test(k) || k === '__proto__') continue;
    if (typeof x === 'string') o[k] = x.slice(0, 5000);
    else if (typeof x === 'boolean' || alsGetal(x) != null) o[k] = x;
  }
  for (const k of GETALLEN) o[k] = alsGetal(ruw[k]);
  for (const k of TEKSTEN) if (typeof ruw[k] !== 'string') delete o[k];
  for (const k of FOTOVELDEN) o[k] = alsFotoId(ruw[k]);
  if (Array.isArray(ruw.versies)) {
    o.versies = ruw.versies
      .slice(0, 50)
      .map(x => ({ foto: alsFotoId(x?.foto), thumb: alsFotoId(x?.thumb), op: alsGetal(x?.op) }))
      .filter(x => x.foto);
  }
  o.id = /^[\w-]{4,40}$/.test(ruw.id || '') ? ruw.id : nieuwId();
  o.bewerkt = ruw.bewerkt === true;
  o.geschat = ruw.geschat === true;
  o.gemaakt ??= Date.now();
  return o;
}
