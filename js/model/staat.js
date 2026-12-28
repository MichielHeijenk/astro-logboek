// De gedeelde toestand van de app. Schermen lezen hieruit en tekenen zichzelf opnieuw via bijVerandering().

import { OBJECT } from '../hemel/catalogus.js';
import { geldigeHorizon } from '../hemel/sterrenkunde.js';
import { bewaar, veiligeSleutel, verwijder, volg } from '../opslag/opslag.js';
import { losseOpnames, normaliseer } from './opname.js';

export const staat = {
  scherm: 'hemelkaart',
  opnames: [],
  wensen: new Set(),
  doelen: new Map(), // objectnaam -> uren
  plek: { naam: 'Utrecht', lat: 52.09, lon: 5.12, horizon: null },
  plekIngesteld: false,
  plekGeladen: false,
  geladen: false,
  weer: null,
  weerFout: false,
};

const tekenaars = new Set();
export const bijVerandering = tekenaar => tekenaars.add(tekenaar);
export function teken() {
  for (const tekenaar of tekenaars) tekenaar();
}

/** Houdt de staat gelijk met de opslag, ook als een ander apparaat of tabblad iets wijzigt. */
export function volgOpslag(bijFout) {
  volg(
    'opnames',
    rijen => {
      staat.opnames = rijen.map(([id, data]) => normaliseer(id, data));
      staat.geladen = true;
      teken();
    },
    bijFout,
  );
  volg(
    'wensen',
    rijen => {
      staat.wensen = new Set(rijen.map(([id, data]) => data.obj || id));
      teken();
    },
    bijFout,
  );
  volg(
    'doelen',
    rijen => {
      staat.doelen = new Map(rijen.map(([id, d]) => [d.obj || id, +d.uren]).filter(([, uren]) => uren > 0));
      teken();
    },
    bijFout,
  );
  volg(
    'instellingen',
    rijen => {
      const { locatie, horizon } = Object.fromEntries(rijen);
      staat.plekGeladen = true;
      staat.plekIngesteld = !!locatie;
      if (locatie) staat.plek = { ...staat.plek, naam: locatie.naam, lat: locatie.lat, lon: locatie.lon };
      staat.plek = { ...staat.plek, horizon: geldigeHorizon(horizon?.graden) };
      teken();
    },
    bijFout,
  );
}

// ---------- vragen aan het logboek

export const objectNaam = id => (OBJECT[id]?.naam ? `${OBJECT[id].naam} (${id})` : id);
export const korteNaam = id => OBJECT[id]?.naam || id;
export const opnamesVan = id =>
  staat.opnames
    .filter(o => o.obj === id)
    .sort((a, b) => (b.start || 0) - (a.start || 0) || (b.samen || 0) - (a.samen || 0));
export const belichtingVan = id =>
  losseOpnames(opnamesVan(id)).reduce((som, o) => som + (o.totaal || 0), 0);
export const vastgelegdeObjecten = () => new Set(staat.opnames.map(o => o.obj));
export const mooisteOpname = id =>
  opnamesVan(id)
    .filter(o => o.thumb)
    .sort((a, b) => (b.ster || 0) - (a.ster || 0))[0];

const BEWEEGT = /^(moon|maan|sun|zon|lunar|solar|mercur|venus|mars|jupiter|saturn|uranus|neptun|c\/|p\/)/i;
/** Object met een vaste plaats aan de hemel: uit de catalogus, of volgens de coördinaten van een opname. */
export function hemelobject(id) {
  if (OBJECT[id]) return OBJECT[id];
  if (BEWEEGT.test(id)) return null;
  const o = staat.opnames.find(x => x.obj === id && x.ra != null && x.dec != null);
  return o ? { id, ra: o.ra, dec: o.dec, mag: 9, t: 'x', naam: '' } : null;
}

// ---------- lijst en belichtingsdoelen

export const wisselWens = id =>
  staat.wensen.has(id)
    ? verwijder('wensen/' + veiligeSleutel(id))
    : bewaar('wensen/' + veiligeSleutel(id), { obj: id, sinds: Date.now() });

export const bewaarDoel = (id, uren) => bewaar('doelen/' + veiligeSleutel(id), { obj: id, uren });
export const wisDoel = id => verwijder('doelen/' + veiligeSleutel(id));

/** Hoe ver een belichtingsdoel is (in seconden), of null zonder doel. */
export function doelStand(id) {
  const uren = staat.doelen.get(id);
  if (!uren) return null;
  const gehaald = belichtingVan(id);
  const doel = uren * 3600;
  return {
    gehaald,
    doel,
    rest: Math.max(0, doel - gehaald),
    deel: Math.min(1, gehaald / doel),
    klaar: gehaald >= doel,
  };
}
export const isBezig = id => doelStand(id)?.klaar === false;
