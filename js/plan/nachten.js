// Welke nacht is gekozen, wat is er dan te doen, en wanneer is een object aan de beurt?

import { GOED, advies, maakNacht } from './advies.js';
import { haalWeer, oordeelNacht, regenTussen } from './weer.js';
import { donker, middag } from '../hemel/sterrenkunde.js';
import { datumSleutel } from '../basis/tekst.js';
import { doelStand, isBezig, staat, teken } from '../model/staat.js';

const TIEN_MINUTEN = 600_000;

/** De middag van de nacht die nu loopt, of anders van de eerstvolgende nacht. */
export function huidigeNacht(nu = Date.now()) {
  const vandaag = middag(nu);
  if (nu >= vandaag) return vandaag;
  const gisteren = new Date(vandaag);
  gisteren.setDate(gisteren.getDate() - 1);
  const vorige = donker(gisteren, staat.plek);
  return vorige && nu < vorige.tot ? +gisteren : vandaag;
}

// ---------- gekozen avond

let gekozen = null; // jjjj-mm-dd, of null: dan loopt de avond vanzelf mee met de klok

export const avondSleutel = () => gekozen ?? datumSleutel(huidigeNacht());
export function avond() {
  const [jaar, maand, dag] = avondSleutel().split('-').map(Number);
  return +new Date(jaar, maand - 1, dag, 12);
}
export function kiesAvond(sleutel) {
  gekozen = !sleutel || sleutel === datumSleutel(huidigeNacht()) ? null : sleutel;
  teken();
}

// ---------- weer

let weerVoor = '';
const plekSleutel = () => `${staat.plek.lat},${staat.plek.lon}`;

export async function laadWeer() {
  const voor = (weerVoor = plekSleutel());
  let weer = null;
  let mislukt = false;
  try {
    weer = await haalWeer(staat.plek);
  } catch {
    mislukt = true;
  }
  if (voor !== weerVoor) return; // intussen is een andere plek gekozen
  staat.weer = weer;
  staat.weerFout = mislukt;
  teken();
}
/** Laadt het weer als dat nog niet voor deze plek is gebeurd, of als het verouderd is. */
export function houdWeerActueel() {
  const oud = !staat.weer || Date.now() - staat.weer.op > 30 * 60_000;
  if (weerVoor !== plekSleutel() || (oud && !document.hidden)) laadWeer();
}
export const weerIsGevraagd = () => weerVoor === plekSleutel();

export const weerOordeel = periode => (staat.weer ? oordeelNacht(staat.weer.uren, periode) : null);

const OPRUIMUUR = 9; // tot dit uur in de ochtend kan de telescoop nog buiten staan

/** Regen van het begin van de avond tot de ochtend erna, of null zonder verwachting. */
export function regenOordeel(dag) {
  const van = new Date(dag).setHours(17, 0, 0, 0);
  const ochtend = new Date(dag);
  ochtend.setDate(ochtend.getDate() + 1);
  return staat.weer ? regenTussen(staat.weer.uren, van, ochtend.setHours(OPRUIMUUR, 0, 0, 0)) : null;
}

// ---------- advies

export const instellingen = {
  get equatoriaal() {
    try {
      return localStorage.getItem('stand') === 'eq';
    } catch {
      return false;
    }
  },
  set equatoriaal(aan) {
    try {
      localStorage.setItem('stand', aan ? 'eq' : 'az');
    } catch {
      // dan geldt de keuze alleen nu niet; de standaard is alt-az
    }
  },
};

/** Alles wat een advies voor een nacht nodig heeft. Bij een "Nee" telt het weer niet mee, anders blijft er niets over. */
export function nachtVan(dag) {
  const periode = donker(dag, staat.plek);
  const weer = periode ? weerOordeel(periode) : null;
  // een avond uit het verleden bekijk je in zijn geheel; van vannacht vallen voorbije uren weg
  const vanaf = dag >= huidigeNacht() ? Date.now() : 0;
  const uren = weer?.kan ? staat.weer.uren : null;
  return { dag, periode, weer, nacht: maakNacht(periode, staat.plek, uren, vanaf) };
}

export const adviesVoor = (o, nacht) =>
  advies(o, nacht, staat.plek, {
    equatoriaal: instellingen.equatoriaal,
    resterend: isBezig(o.id) ? doelStand(o.id).rest / 60 : 0,
  });

/** Objecten met een open belichtingsdoel gaan voor, het meest als ze bijna klaar zijn. */
export const voorrang = id => (isBezig(id) ? 0.6 + 0.9 * doelStand(id).deel : 0);
export const planningGewicht = id =>
  (staat.wensen.has(id) ? 1.25 : 1) * (isBezig(id) ? 1.2 + 0.3 * doelStand(id).deel : 1);

// ---------- volgende goede nacht

let bewaard = { sleutel: '', nachten: [] };

/** De komende nachten: anderhalve maand per dag, daarna tot een jaar vooruit per zes dagen. */
function komendeNachten() {
  const begin = huidigeNacht();
  const sleutel = JSON.stringify([begin, staat.plek, staat.weer?.op, Math.floor(Date.now() / TIEN_MINUTEN)]);
  if (bewaard.sleutel === sleutel) return bewaard.nachten;
  const nachten = [];
  for (let i = 0; i <= 360; i += i < 45 ? 1 : 6) {
    const dag = new Date(begin);
    dag.setDate(dag.getDate() + i);
    const n = nachtVan(+dag);
    if (n.periode && n.weer?.kan !== 0) nachten.push(n);
  }
  bewaard = { sleutel, nachten };
  return nachten;
}

/** Eerstvolgende goede nacht voor een object, anders de beste kans in het komende jaar, of null. */
export function goedeNacht(o) {
  let beste = null;
  for (const n of komendeNachten()) {
    const A = adviesVoor(o, n.nacht);
    if (!A.blok) continue;
    if (A.cijfer >= GOED) return { ...n, A, goed: true };
    if (!beste || A.cijfer > beste.A.cijfer) beste = { ...n, A, goed: false };
  }
  return beste;
}
