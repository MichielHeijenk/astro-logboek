// Eenvoudige sterrenkunde, nauwkeurig tot enkele tienden van een graad: ruim genoeg om te plannen.
// Tijden zijn in milliseconden sinds 1970, hoeken in graden.
// Een plek is { naam, lat, lon, horizon }, met horizon een lijst hoogtes vanaf het noorden, of null.

const UUR = 3_600_000;
const DAG = 24 * UUR;
export const TIJDVAK = 600_000; // tien minuten: de stap waarmee een nacht wordt doorgerekend

export const RAD = Math.PI / 180;
export const sin = x => Math.sin(x * RAD);
export const cos = x => Math.cos(x * RAD);
export const asin = x => Math.asin(Math.min(1, Math.max(-1, x))) / RAD;
export const atan2 = (y, x) => Math.atan2(y, x) / RAD;
export const mod = (a, n) => ((a % n) + n) % n;

const dagenSinds2000 = t => t / DAG + 2440587.5 - 2451545;
export const sterrentijd = (t, lon) => mod(280.46061837 + 360.98564736629 * dagenSinds2000(t) + lon, 360);

/** Coördinaten van een object. Bewegende objecten hebben een functie positie(tijd). */
export const positie = (object, t) => (typeof object.positie === 'function' ? object.positie(t) : object);

// ---------- zon en maan

function vanEcliptica(lengte, breedte) {
  const helling = 23.439;
  return {
    ra: mod(atan2(sin(lengte) * cos(helling) - Math.tan(breedte * RAD) * sin(helling), cos(lengte)), 360),
    dec: asin(sin(breedte) * cos(helling) + cos(breedte) * sin(helling) * sin(lengte)),
  };
}

function zonslengte(d) {
  const g = 357.529 + 0.98560028 * d;
  return 280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g);
}
export const zon = t => vanEcliptica(zonslengte(dagenSinds2000(t)), 0);

/** Plaats van de maan, het verlichte deel (0-1) en of hij wast. */
export function maan(t) {
  const d = dagenSinds2000(t);
  const L = 218.316 + 13.176396 * d; // gemiddelde lengte
  const M = 134.963 + 13.064993 * d; // anomalie van de maan
  const F = 93.272 + 13.22935 * d; // afstand tot de knoop
  const D = 297.85 + 12.190749 * d; // elongatie
  const g = 357.529 + 0.98560028 * d; // anomalie van de zon
  const lengte =
    L +
    6.289 * sin(M) +
    1.274 * sin(2 * D - M) +
    0.658 * sin(2 * D) +
    0.214 * sin(2 * M) -
    0.186 * sin(g) -
    0.114 * sin(2 * F);
  const breedte = 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F);
  const verschil = lengte - zonslengte(d);
  return {
    ...vanEcliptica(lengte, breedte),
    licht: (1 - cos(breedte) * cos(verschil)) / 2,
    wassend: mod(verschil, 360) < 180,
  };
}

// ---------- waar staat iets aan de hemel

const hoogteBij = (dec, uurhoek, lat) => asin(sin(dec) * sin(lat) + cos(dec) * cos(lat) * cos(uurhoek));
const azimutBij = (dec, uurhoek, lat) =>
  mod(atan2(-sin(uurhoek) * cos(dec), sin(dec) * cos(lat) - cos(dec) * sin(lat) * cos(uurhoek)), 360);

export function hoogte(object, t, plek) {
  const { ra, dec } = positie(object, t);
  return hoogteBij(dec, sterrentijd(t, plek.lon) - ra, plek.lat);
}

/** Windrichting: 0 = noord, 90 = oost. */
export function azimut(object, t, plek) {
  const { ra, dec } = positie(object, t);
  return azimutBij(dec, sterrentijd(t, plek.lon) - ra, plek.lat);
}

/** Hoek tussen twee punten aan de hemel ({ ra, dec }). */
export const afstand = (a, b) =>
  Math.acos(Math.min(1, Math.max(-1, sin(a.dec) * sin(b.dec) + cos(a.dec) * cos(b.dec) * cos(a.ra - b.ra)))) /
  RAD;

/** Omgekeerd: declinatie en uurhoek van een punt met deze windrichting en hoogte. */
export const vanHorizon = (az, h, lat) => ({
  dec: asin(sin(lat) * sin(h) + cos(lat) * cos(h) * cos(az)),
  uurhoek: atan2(-sin(az) * cos(h), cos(lat) * sin(h) - sin(lat) * cos(h) * cos(az)),
});

/** Hoogste stand van een object binnen een periode { van, tot }. */
export function hoogsteStand(object, periode, plek) {
  let beste = { hoogte: -90, t: 0 };
  if (!periode) return beste;
  for (let t = periode.van; t <= periode.tot; t += TIJDVAK) {
    const h = hoogte(object, t, plek);
    if (h > beste.hoogte) beste = { hoogte: h, t };
  }
  return beste;
}

// ---------- de eigen horizon

const LAAGSTE = 30; // graden; daaronder kost de dampkring te veel kwaliteit
const LAAGSTE_BEKEND = 25; // lager mag als bekend is wat er in de weg staat
const MARGE = 2;

/** Geeft de lijst terug als het een bruikbare horizon is, anders null. */
export const geldigeHorizon = lijst =>
  Array.isArray(lijst) &&
  lijst.length >= 8 &&
  lijst.length <= 360 &&
  lijst.every(x => typeof x === 'number' && x >= 0 && x <= 90)
    ? lijst
    : null;

/** Hoe hoog obstakels reiken in een windrichting. */
export function obstakelHoogte(az, horizon) {
  if (!horizon) return 0;
  const n = horizon.length;
  const x = (mod(az, 360) / 360) * n;
  const i = Math.floor(x);
  return horizon[i % n] * (1 - x + i) + horizon[(i + 1) % n] * (x - i);
}
export const minimaleHoogte = ({ horizon }) => (horizon ? LAAGSTE_BEKEND : LAAGSTE);
export const isVrij = (h, az, plek) =>
  h >= Math.max(minimaleHoogte(plek), plek.horizon ? obstakelHoogte(az, plek.horizon) + MARGE : 0);
/** Hoog genoeg, maar achter een obstakel. */
export const isAfgedekt = (h, az, plek) =>
  !!plek.horizon && h >= LAAGSTE_BEKEND && h < obstakelHoogte(az, plek.horizon) + MARGE;

/** Komt een vast object ooit vrij en hoog genoeg te staan op deze plek? */
export function isHaalbaar(object, plek) {
  for (let uurhoek = -180; uurhoek < 180; uurhoek += 3) {
    const h = hoogteBij(object.dec, uurhoek, plek.lat);
    if (isVrij(h, azimutBij(object.dec, uurhoek, plek.lat), plek)) return true;
  }
  return false;
}

// ---------- donker

/** 12 uur 's middags, lokale tijd, op de dag van dit tijdstip. */
export const middag = tijd => new Date(tijd).setHours(12, 0, 0, 0);

const DONKER = -18;
const GRIJS = -12;
const KORTSTE_NACHT = 1.5 * UUR;

/**
 * Donkere uren tussen deze middag en de volgende: { van, tot }, of null.
 * Is het korter dan anderhalf uur echt donker (rond de zomer), dan de uren met de zon
 * lager dan 12 graden onder de horizon, met grijs: true.
 */
export function donker(dag, plek) {
  const begin = middag(dag);
  const standen = Array.from({ length: 289 }, (_, i) => {
    const t = begin + i * 300_000;
    return [t, hoogte(zon(t), t, plek)];
  });
  const periode = grens => {
    const lager = standen.filter(([, h]) => h < grens);
    return lager.length ? { van: lager[0][0], tot: lager.at(-1)[0] } : null;
  };
  const echt = periode(DONKER);
  if (echt && echt.tot - echt.van >= KORTSTE_NACHT) return echt;
  const grijs = periode(GRIJS);
  return grijs ? { ...grijs, grijs: true } : echt;
}

/** Opkomst en ondergang van de maan tussen deze middag en de volgende. */
export function maanTijden(dag, plek) {
  const begin = middag(dag);
  let op = null;
  let onder = null;
  let vorige = null;
  for (let t = begin; t <= begin + DAG; t += 300_000) {
    const h = hoogte(maan(t), t, plek);
    if (vorige !== null) {
      if (vorige < 0 && h >= 0) op ??= t;
      if (vorige >= 0 && h < 0) onder ??= t;
    }
    vorige = h;
  }
  return { op, onder };
}
