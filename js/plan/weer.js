// Weersverwachting van Open-Meteo: KNMI (2 km) met vier andere modellen ernaast, en een oordeel per nacht.
// Per uur stemmen de modellen of het helder is. Een gemiddelde zou verbergen dat ze het oneens zijn.

const UUR = 3_600_000;
const VERS = 0.5 * UUR; // zo lang wordt een verwachting hergebruikt
const BRUIKBAAR = 12 * UUR; // zonder verbinding mag een oudere verwachting tot deze leeftijd
const OPSLAG = 'weer';

// Het KNMI-model loopt 2,5 dag vooruit. Bewust niet knmi_seamless: dat gaat daarna verder met ECMWF,
// en dan zou ECMWF dubbel meetellen.
const KNMI = 'knmi_harmonie_arome_netherlands';
export const MODELLEN = [KNMI, 'icon_seamless', 'ecmwf_ifs', 'meteofrance_seamless', 'ukmo_seamless'];
const GROOTHEDEN = [
  'cloud_cover',
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
  'visibility',
  'wind_speed_10m',
  'wind_gusts_10m',
  'temperature_2m',
  'dew_point_2m',
  'precipitation',
];

/** Grenzen voor het oordeel. Bewolking in procenten, wind in km/u, zicht in meters, regen in mm. */
export const GRENS = { helder: 25, bewolkt: 55, windstoot: 75, mist: 1000, regen: 0.1 };
/** Bijna verzadigde lucht zonder wind: dan kan er mist ontstaan, ook als het model die niet ziet. */
const NEVEL = { dauwmarge: 1, wind: 7 };
/** Dit deel van de stemmen moet een uur bruikbaar vinden om het nog een kans te geven. */
const KANS = 0.5;

const gemiddelde = lijst => {
  const bekend = lijst.filter(x => x != null);
  return bekend.length ? bekend.reduce((a, b) => a + b, 0) / bekend.length : null;
};

/** Lage bewolking houdt al het licht tegen, een dunne hoge sluier maar een deel. */
function demping(laag, midden, hoog, totaal) {
  if (laag == null || midden == null || hoog == null) return totaal;
  return 100 * (1 - (1 - laag / 100) * (1 - (0.85 * midden) / 100) * (1 - (0.4 * hoog) / 100));
}

/** KNMI telt dubbel: dat model is voor Nederland het fijnst en wordt elk uur ververst. */
const stemmen = (perModel, test) =>
  Object.entries(perModel).reduce((som, [m, wolk]) => som + (test(wolk) ? (m === KNMI ? 2 : 1) : 0), 0);

/** 2 = vrijwel alle modellen helder (KNMI in elk geval), 1 = ze twijfelen, 0 = bewolkt. */
function stemUitslag(perModel) {
  const waarden = Object.values(perModel);
  const helder = waarden.filter(w => w <= GRENS.helder).length;
  const nodig = waarden.length - (waarden.length >= 4 ? 1 : 0);
  if (helder >= nodig && (perModel[KNMI] ?? 0) <= GRENS.helder) return 2;
  const bruikbaar = stemmen(perModel, w => w <= GRENS.bewolkt) / stemmen(perModel, () => true);
  return bruikbaar >= KANS ? 1 : 0;
}

/** 2 = regen verwacht (KNMI of minstens de helft van de modellen), 1 = kans op regen, 0 = droog. */
function regenKans(perModel) {
  const waarden = Object.values(perModel).filter(x => x != null);
  const nat = waarden.filter(mm => mm >= GRENS.regen).length;
  if (!nat) return 0;
  if (perModel[KNMI] >= GRENS.regen || nat >= waarden.length / 2) return 2;
  return nat >= 2 || gemiddelde(waarden) >= GRENS.regen ? 1 : 0;
}

/** Antwoord van Open-Meteo naar een lijst uren. staat: 0 = onbruikbaar, 1 = twijfel, 2 = helder. */
export function verwerkWeer({ hourly }) {
  const lees = (grootheid, model, i) => hourly[`${grootheid}_${model}`]?.[i] ?? null;
  return hourly.time.flatMap((seconden, i) => {
    const alle = (grootheid, j = i) => gemiddelde(MODELLEN.map(m => lees(grootheid, m, j)));
    const perModel = {};
    for (const m of MODELLEN) {
      const [laag, midden, hoog, totaal] = ['_low', '_mid', '_high', ''].map(x =>
        lees('cloud_cover' + x, m, i),
      );
      const wolk = demping(laag, midden, hoog, totaal);
      if (wolk != null) perModel[m] = wolk;
    }
    const modellen = Object.keys(perModel);
    if (!modellen.length) return [];
    const wolk = gemiddelde([...modellen, ...modellen.filter(m => m === KNMI)].map(m => perModel[m]));
    // regen en windstoten gaan bij Open-Meteo over het uur vóór het tijdstip, dus kijk een uur verder
    const straks = Math.min(i + 1, hourly.time.length - 1);
    const zicht = lees('visibility', KNMI, i) ?? alle('visibility');
    const temperatuur = alle('temperature_2m');
    const dauwpunt = alle('dew_point_2m');
    const wind = alle('wind_speed_10m');
    const uur = {
      t: seconden * 1000,
      wolk,
      perModel,
      windstoot: alle('wind_gusts_10m', straks) ?? 0,
      temperatuur,
      dauwpunt,
      regen: regenKans(Object.fromEntries(MODELLEN.map(m => [m, lees('precipitation', m, straks)]))),
      mist: zicht != null && zicht < GRENS.mist,
      nevel:
        temperatuur != null &&
        dauwpunt != null &&
        wind != null &&
        temperatuur - dauwpunt < NEVEL.dauwmarge &&
        wind < NEVEL.wind,
    };
    const onbruikbaar = uur.regen === 2 || uur.mist || uur.windstoot > GRENS.windstoot;
    const uitslag = stemUitslag(perModel);
    return [{ ...uur, staat: onbruikbaar ? 0 : uur.nevel || uur.regen ? Math.min(1, uitslag) : uitslag }];
  });
}

function langsteReeks(uren, staat) {
  let beste = [];
  let huidige = [];
  for (const u of uren) {
    huidige = u.staat >= staat ? [...huidige, u] : [];
    if (huidige.length > beste.length) beste = huidige;
  }
  return beste;
}

export const TE_BEWOLKT = 'Bewolkt';
function redenVanNee(uren) {
  const meer = (test, deel) => uren.filter(test).length > uren.length * deel;
  if (uren.filter(u => stemUitslag(u.perModel)).length < 2) return TE_BEWOLKT;
  if (meer(u => u.regen === 2, 1 / 2)) return 'Regen';
  if (meer(u => u.mist, 1 / 2)) return 'Mist';
  if (meer(u => u.windstoot > GRENS.windstoot, 1 / 3)) return 'Harde wind';
  return 'Te kort helder';
}

/**
 * Oordeel over de donkere uren van een nacht die nog komen.
 * @returns null als er geen verwachting is; anders kan: 0 = nee, 1 = misschien, 2 = ja
 */
export function oordeelNacht(alleUren, periode, nu = Date.now()) {
  if (!periode)
    return { kan: 0, titel: 'Niet donker genoeg', reden: 'Niet donker genoeg', uren: [], modellen: 0 };
  const uren = alleUren.filter(u => u.t > periode.van - UUR && u.t < periode.tot && u.t + UUR > nu);
  if (!uren.length) return null;

  const goed = langsteReeks(uren, 2);
  const matig = langsteReeks(uren, 1);
  const kan = goed.length >= 2 ? 2 : matig.length >= 2 ? 1 : 0;
  const reeks = kan === 2 ? goed : matig;

  const modellen = MODELLEN.filter(m => uren.some(u => m in u.perModel));
  const vindt = kan
    ? m => reeks.filter(u => (u.perModel[m] ?? 100) <= GRENS.bewolkt).length >= reeks.length / 2
    : m => uren.filter(u => (u.perModel[m] ?? 100) > GRENS.bewolkt).length >= uren.length / 2;
  const eens = modellen.filter(vindt).length;
  const ver = !modellen.includes(KNMI); // verder dan 2,5 dag: nog te onzeker voor een stellig oordeel

  const reden = kan ? '' : redenVanNee(uren);
  const verschillen = uren
    .filter(u => u.temperatuur != null && u.dauwpunt != null)
    .map(u => u.temperatuur - u.dauwpunt);
  return {
    kan,
    titel: kan === 2 ? (ver ? 'Kansrijk' : 'Helder') : kan === 1 ? (ver ? 'Mogelijk' : 'Wisselend') : reden,
    reden,
    ver,
    nevel: reeks.some(u => u.nevel),
    van: kan ? Math.max(reeks[0].t, periode.van) : null,
    tot: kan ? Math.min(reeks.at(-1).t + UUR, periode.tot) : null,
    bewolking: gemiddelde(uren.map(u => u.wolk)),
    windstoot: Math.max(...uren.map(u => u.windstoot)),
    /** Kleinste verschil tussen temperatuur en dauwpunt: hoe kleiner, hoe meer dauw. */
    dauwmarge: verschillen.length ? Math.min(...verschillen) : null,
    eens,
    modellen: modellen.length,
    uren,
  };
}

/**
 * Regen in een periode, ook buiten de donkere uren: de telescoop staat er dan misschien nog.
 * @returns null als er geen verwachting is; anders zeker (regen verwacht) en kans (eerste kans), als tijdstip of null
 */
export function regenTussen(alleUren, van, tot, nu = Date.now()) {
  const uren = alleUren.filter(u => u.t + UUR > Math.max(van, nu) && u.t < tot);
  if (!uren.length) return null;
  const eerste = niveau => uren.find(u => u.regen >= niveau)?.t ?? null;
  return { zeker: eerste(2), kans: eerste(1), volledig: uren.at(-1).t + UUR >= tot };
}

function leesBewaard(sleutel) {
  try {
    const bewaard = JSON.parse(localStorage.getItem(OPSLAG));
    return bewaard?.sleutel === sleutel ? bewaard : null;
  } catch {
    return null;
  }
}

/** Haalt de verwachting op. Geeft { op, uren, verouderd }. */
export async function haalWeer(plek) {
  const sleutel = [plek.lat, plek.lon, ...MODELLEN].join(); // andere modellen: opnieuw ophalen
  const bewaard = leesBewaard(sleutel);
  const leeftijd = bewaard ? Date.now() - bewaard.op : Infinity;
  if (leeftijd < VERS) return { op: bewaard.op, uren: verwerkWeer(bewaard.d) };
  try {
    const adres = new URL('https://api.open-meteo.com/v1/forecast');
    adres.search = new URLSearchParams({
      latitude: plek.lat,
      longitude: plek.lon,
      hourly: GROOTHEDEN.join(),
      models: MODELLEN.join(),
      timeformat: 'unixtime',
      forecast_days: 8,
    });
    const antwoord = await fetch(adres, { signal: AbortSignal.timeout(12_000) });
    if (!antwoord.ok) throw Error('de weerdienst gaf fout ' + antwoord.status);
    const d = await antwoord.json();
    const uren = verwerkWeer(d);
    if (!uren.length) throw Error('de weerdienst gaf geen gegevens');
    const op = Date.now();
    try {
      localStorage.setItem(OPSLAG, JSON.stringify({ sleutel, op, d }));
    } catch {
      // vol: dan de volgende keer gewoon opnieuw ophalen
    }
    return { op, uren };
  } catch (e) {
    if (leeftijd < BRUIKBAAR) return { op: bewaard.op, uren: verwerkWeer(bewaard.d), verouderd: true };
    throw e;
  }
}
