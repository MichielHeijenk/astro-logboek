// Wat is deze nacht de moeite waard, met welke instellingen, en in welke volgorde?

import {
  afmeting,
  dankbaarheid,
  eigenBelichting,
  heeftFelleKern,
  isReflectienevel,
  tipVoor,
} from '../hemel/objectkennis.js';
import { afstand, azimut, hoogte, isAfgedekt, isVrij, maan, sin, TIJDVAK } from '../hemel/sterrenkunde.js';
import { TELESCOOP } from './telescoop.js';

const VAK_MINUTEN = TIJDVAK / 60_000;
const begrens = x => Math.max(0, Math.min(1, x));
const gemiddelde = lijst => lijst.reduce((a, b) => a + b, 0) / lijst.length;

/** Straalt vooral in de kleuren die het lijnenfilter doorlaat. */
const isLijnenNevel = o => 'nps'.includes(o.t) && !isReflectienevel(o);
/** Bestaat uit sterren: heeft weinig last van maan en schemering. */
const isSterrenDoel = o => 'obx'.includes(o.t) && !isReflectienevel(o);

// ---------- scores van 0 tot 1

const hoogteScore = h => begrens((sin(h) - 0.2) / 0.75);
const wolkScore = wolk => (wolk == null ? 1 : 1 - 0.6 * begrens((wolk - 20) / 40));

function maanScore(o, maanstand, isOp, t) {
  if (!isOp) return 1;
  const last = isSterrenDoel(o) ? 0.15 : isLijnenNevel(o) ? 0.4 : 0.95;
  const hoek = afstand(maanstand, o.positie ? o.positie(t) : o);
  const vlakbij = hoek < 25 && maanstand.licht > 0.35 ? 0.4 : 0;
  return begrens(1 - maanstand.licht * last * (1 - hoek / 200) - vlakbij);
}

/** In een grijze nacht verdrinken vooral zwakke, uitgestrekte objecten. */
function grijsScore(o) {
  if (isSterrenDoel(o)) return 0.95;
  if (isLijnenNevel(o)) return 0.7;
  return o.mag <= 7 ? 0.55 : 0.4;
}

function fotogeniekScore(o, { lengte }) {
  const helder = begrens((11.5 - o.mag) / 6);
  const passend = lengte < 2 ? 0.1 : lengte < 4 ? 0.35 : lengte <= 72 ? 1 : 0.65;
  return 0.7 * dankbaarheid(o) + 0.3 * (0.6 * helder + 0.4 * passend);
}

// ---------- de nacht

/**
 * Bruikbare tijdvakken van een nacht: donker, niet te bewolkt en niet voorbij.
 * @param periode uitkomst van donker()
 * @param uren uitkomst van verwerkWeer(), of null als het weer niet meetelt
 * @param vanaf tijdvakken voor dit tijdstip vallen weg
 */
export function maakNacht(periode, plek, uren = null, vanaf = 0) {
  const vakken = [];
  if (periode) {
    for (let t = periode.van; t <= periode.tot; t += TIJDVAK) {
      if (t + TIJDVAK / 2 < vanaf) continue;
      const uur = uren?.find(u => t >= u.t && t < u.t + 3_600_000);
      if (uur && !uur.staat) continue;
      const maanstand = maan(t);
      vakken.push({ t, maanstand, maanOp: hoogte(maanstand, t, plek) > 0, wolk: uur?.wolk ?? null });
    }
  }
  return { vakken, grijs: !!periode?.grijs };
}

/** Aaneengesloten reeksen waarin een object vrij en hoog genoeg staat. */
function vrijeReeksen(punten, plek) {
  const reeksen = [];
  for (const p of punten) {
    if (!isVrij(p.h, p.az, plek)) continue;
    const laatste = reeksen.at(-1);
    if (laatste && p.t - laatste.at(-1).t <= TIJDVAK * 1.1) laatste.push(p);
    else reeksen.push([p]);
  }
  return reeksen;
}

/** Het beste blok van hooguit `gewenst` tijdvakken: hoog, helder en liefst lang genoeg. */
function besteBlok(reeksen, gewenst, equatoriaal) {
  let beste = null;
  for (const reeks of reeksen) {
    const n = Math.min(reeks.length, gewenst);
    for (let i = 0; i + n <= reeks.length; i++) {
      const deel = reeks.slice(i, i + n);
      // vlak bij het zenit draait het beeld in alt-az zo snel dat hoger niet beter is
      const stand = gemiddelde(deel.map(p => (!equatoriaal && p.h > 80 ? 55 : p.h)));
      const wolk = deel[0].wolk == null ? null : gemiddelde(deel.map(p => p.wolk ?? 0));
      const waarde = stand * (1 - (0.8 * (wolk ?? 0)) / 100) * Math.sqrt(n / gewenst);
      if (beste && waarde <= beste.waarde) continue;
      beste = {
        waarde,
        stand,
        wolk,
        van: deel[0].t,
        tot: deel.at(-1).t + TIJDVAK,
        hoogste: Math.max(...deel.map(p => p.h)),
      };
    }
  }
  return beste;
}

// ---------- instellingen

/** Aanbevolen totale belichting in minuten. */
export function aanbevolenMinuten(o) {
  const eigen = eigenBelichting(o);
  if (eigen) return eigen;
  if (isReflectienevel(o)) return 180;
  switch (o.t) {
    case 'o':
    case 'x':
      return 30;
    case 'b':
      return 60;
    case 'p':
      return 90;
    case 'g':
      return o.mag < 8 ? 120 : o.mag < 9.3 ? 180 : 240;
    default:
      return o.mag < 5.5 && afmeting(o).lengte < 100 ? 90 : 210;
  }
}

function secondenPerOpname(o, { equatoriaal, inZenit }, telescoop) {
  const { kort, azimutaal, equatoriaal: eq } = telescoop.belichting;
  if (heeftFelleKern(o) || o.t === 'o' || o.t === 'b') return kort;
  if (equatoriaal) return isLijnenNevel(o) ? eq.nevel : eq.overig;
  return isLijnenNevel(o) && !inZenit ? azimutaal.nevel : azimutaal.overig;
}

function kaderAdvies({ lengte, breedte }, { beeld }) {
  if (lengte < 4) return ['Klein in beeld', 'Geen mozaïek, achteraf bijsnijden'];
  if (lengte < beeld.breedte - 2) return ['Past in één beeld', 'Standaardkader'];
  if (lengte <= beeld.hoogte - 5 && breedte <= beeld.breedte - 5) {
    return ['Past net', 'Controleer de ligging, anders licht mozaïek'];
  }
  return ['Groter dan het beeld', 'Mozaïek, of kies een deel'];
}

function toelichting(o, { inZenit, afgedekt }) {
  let filter = 'Sterren stralen in alle kleuren, daarom blijft het LP-filter uit.';
  if (isReflectienevel(o)) filter = '';
  else if (isLijnenNevel(o)) {
    filter =
      'Dit object straalt vooral in de kleuren die het LP-filter doorlaat, dus het filter dempt de achtergrond en spaart de nevel.';
  } else if (o.t === 'g') {
    filter = 'Een sterrenstelsel straalt in alle kleuren, daarom blijft het LP-filter uit.';
  }
  return [
    filter,
    tipVoor(o),
    inZenit &&
      'Hij komt bijna recht boven je. Daar draait het beeld in alt-az het snelst, dus houd het op 10 seconden.',
    afgedekt &&
      'Een deel van de nacht staat hij achter een obstakel aan je horizon. De tijden houden daar rekening mee.',
  ]
    .filter(Boolean)
    .join(' ');
}

function toelichtingMaan(o, midden, grijs) {
  let tekst = 'De maan zit je hier niet in de weg.';
  if (midden.isOp && midden.maanstand.licht > 0.35) {
    if (midden.hoek < 25) {
      tekst = `De maan staat er maar ${Math.round(midden.hoek)}° vandaan, kies liever een ander doel of een andere nacht.`;
    } else if (isSterrenDoel(o)) tekst = 'De maan stoort hier weinig.';
    else if (isLijnenNevel(o)) tekst = 'Met het LP-filter is dit ondanks de maan goed te doen.';
    else tekst = 'Het maanlicht kost je hier veel contrast. Bewaar dit object liever voor een donkere nacht.';
  }
  if (!grijs) return tekst;
  if (isSterrenDoel(o))
    return tekst + ' De lucht blijft grijs, maar voor een sterrenhoop is dat geen probleem.';
  if (isLijnenNevel(o)) {
    return tekst + ' De lucht blijft grijs. Het LP-filter helpt, maar verwacht minder zwakke details.';
  }
  return tekst + ' De lucht blijft grijs, dus bewaar dit object liever voor na de zomer.';
}

/**
 * Advies voor één object in één nacht.
 * @param o object uit de catalogus
 * @param nacht uitkomst van maakNacht()
 * @param {{equatoriaal?: boolean, resterend?: number, telescoop?: object}} opties
 *   resterend: minuten die nog nodig zijn voor een eigen belichtingsdoel
 * @returns cijfer (1-10), blok (beste tijdvak of null), instellingen en toelichting
 */
export function advies(o, nacht, plek, { equatoriaal = false, resterend = 0, telescoop = TELESCOOP } = {}) {
  const maat = afmeting(o);
  const minuten = resterend ? Math.max(20, Math.ceil(resterend / 10) * 10) : aanbevolenMinuten(o);
  const punten = nacht.vakken.map(vak => ({ ...vak, h: hoogte(o, vak.t, plek), az: azimut(o, vak.t, plek) }));
  const reeksen = vrijeReeksen(punten, plek);
  const vrijeMinuten = reeksen.flat().length * VAK_MINUTEN;
  const blok = besteBlok(reeksen, Math.max(1, Math.round(minuten / VAK_MINUTEN)), equatoriaal);

  const inZenit = !equatoriaal && blok?.hoogste > 75;
  const afgedekt = reeksen.length > 0 && punten.some(p => isAfgedekt(p.h, p.az, plek));
  const fotogeniek = fotogeniekScore(o, maat);
  const delen = [['Fotogeniek', fotogeniek]];
  let cijfer = 1;
  let maanTekst = '';
  if (blok) {
    const t = (blok.van + blok.tot) / 2;
    const maanstand = maan(t);
    const isOp = hoogte(maanstand, t, plek) > 0;
    const midden = { maanstand, isOp, hoek: afstand(maanstand, o.positie ? o.positie(t) : o) };
    const scoreHoogte = hoogteScore(blok.stand);
    const scoreTijd = begrens(vrijeMinuten / minuten);
    const scoreMaan = maanScore(o, maanstand, isOp, t);
    // fotogeniek 45%, hoogte 35% en tijd 20%, daarna gedempt door maanlicht, bewolking en schemering
    const basis = 0.45 * fotogeniek + 0.35 * scoreHoogte + 0.2 * scoreTijd;
    cijfer =
      1 + 9 * basis * (0.35 + 0.65 * scoreMaan) * wolkScore(blok.wolk) * (nacht.grijs ? grijsScore(o) : 1);
    delen.push(['Hoogte', scoreHoogte], ['Tijd', scoreTijd], ['Maan', scoreMaan]);
    if (blok.wolk != null) delen.push(['Helder', begrens(1 - blok.wolk / 100)]);
    maanTekst = toelichtingMaan(o, midden, nacht.grijs);
  }

  return {
    cijfer,
    delen,
    blok,
    reeksen,
    minuten,
    vrijeMinuten,
    maat,
    metFilter: isLijnenNevel(o),
    filter: isLijnenNevel(o) ? telescoop.filter.aan : telescoop.filter.uit,
    seconden: secondenPerOpname(o, { equatoriaal, inZenit }, telescoop),
    kader: kaderAdvies(maat, telescoop),
    tekst: [toelichting(o, { inZenit, afgedekt }), maanTekst].filter(Boolean).join(' '),
  };
}

export const oordeel = cijfer =>
  cijfer >= 8 ? 'uitstekend' : cijfer >= GOED ? 'goed' : cijfer >= 5 ? 'redelijk' : 'matig';
export const GOED = 6.5;

// ---------- avondplanning

const MEESTE_DOELEN = 4;
const KANDIDATEN = 24;
const BREEDTE = 14; // hoeveel tussenstanden per tijdvak worden bewaard
const KORTSTE = 3; // tijdvakken

/**
 * Welke doelen na elkaar leveren samen het meeste op? Tussen twee doelen zit één tijdvak om te richten.
 * @param lijst [{ o, A }], beste eerst, met A uit advies()
 * @param gewicht extra gewicht per object, bijvoorbeeld voor een eigen lijst
 * @returns [{ o, A, van, tot }]
 */
export function maakPlanning(nacht, lijst, gewicht = () => 1) {
  const { vakken } = nacht;
  if (vakken.length < KORTSTE) return [];
  const begin = vakken[0].t;
  const index = t => Math.round((t - begin) / TIJDVAK);
  const einde = index(vakken.at(-1).t) + 1;

  const kandidaten = lijst.slice(0, KANDIDATEN).map(({ o, A }) => {
    const waarde = new Float32Array(einde);
    for (const p of A.reeksen.flat()) {
      waarde[index(p.t)] =
        (A.cijfer / 10) ** 2 *
        (0.5 + 0.5 * hoogteScore(p.h)) *
        (0.35 + 0.65 * maanScore(o, p.maanstand, p.maanOp, p.t)) *
        wolkScore(p.wolk) *
        gewicht(o);
    }
    return { o, A, waarde, gewenst: Math.max(KORTSTE, Math.round(A.minuten / VAK_MINUTEN)) };
  });

  // per tijdvak de beste tussenstanden; elke stand schuift een vak op of begint aan een nieuw doel
  const standen = Array.from({ length: einde + 2 }, () => []);
  standen[0].push({ som: 0, doelen: [] });
  let beste = standen[0][0];
  const voegToe = (i, stand) => {
    standen[Math.min(einde + 1, i)].push(stand);
    if (stand.som > beste.som) beste = stand;
  };
  for (let i = 0; i < einde; i++) {
    standen[i].sort((a, b) => b.som - a.som);
    for (const stand of standen[i].slice(0, BREEDTE)) {
      standen[i + 1].push(stand);
      if (stand.doelen.length >= MEESTE_DOELEN) continue;
      for (const k of kandidaten) {
        if (stand.doelen.some(x => x.o === k.o)) continue;
        const uiterste = Math.min(einde, i + Math.round(k.gewenst * 1.5));
        let som = 0;
        for (let j = i, n = 1; j < uiterste && k.waarde[j] > 0; j++, n++) {
          som += k.waarde[j] * (n <= k.gewenst ? 1 : 0.35); // langer dan gewenst levert minder op
          const stopHier = n % 3 === 0 || n === k.gewenst || j + 1 === uiterste || !(k.waarde[j + 1] > 0);
          if (n < KORTSTE || !stopHier) continue;
          voegToe(j + 2, {
            som: stand.som + som * (0.6 + 0.4 * Math.min(1, n / k.gewenst)) - 0.15,
            doelen: [
              ...stand.doelen,
              { o: k.o, A: k.A, van: begin + i * TIJDVAK, tot: begin + (j + 1) * TIJDVAK },
            ],
          });
        }
      }
    }
  }
  return beste.doelen;
}
