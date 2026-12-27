// Weersverwachting van Open-Meteo: KNMI (2 km) met drie andere modellen ernaast, en een oordeel per nacht.

const UUR = 3_600_000;
const VERS = 0.5 * UUR; // zo lang wordt een verwachting hergebruikt
const BRUIKBAAR = 12 * UUR; // zonder verbinding mag een oudere verwachting tot deze leeftijd
const OPSLAG = 'weer';

const MODELLEN = ['knmi_seamless', 'icon_seamless', 'ecmwf_ifs025', 'meteofrance_seamless'];
const KNMI = MODELLEN[0];
const GROOTHEDEN = [
  'cloud_cover',
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
  'visibility',
  'wind_gusts_10m',
  'temperature_2m',
  'dew_point_2m',
  'precipitation',
];

/** Grenzen voor het oordeel. Bewolking in procenten, wind in km/u, zicht in meters. */
export const GRENS = { helder: 25, bewolkt: 55, windstoot: 75, mist: 1000, regen: 0.1 };

const gemiddelde = lijst => {
  const bekend = lijst.filter(x => x != null);
  return bekend.length ? bekend.reduce((a, b) => a + b, 0) / bekend.length : null;
};

/** Lage bewolking houdt al het licht tegen, een dunne hoge sluier maar een deel. */
function demping(laag, midden, hoog, totaal) {
  if (laag == null || midden == null || hoog == null) return totaal;
  return 100 * (1 - (1 - laag / 100) * (1 - (0.85 * midden) / 100) * (1 - (0.4 * hoog) / 100));
}

/** Antwoord van Open-Meteo naar een lijst uren. staat: 0 = onbruikbaar, 1 = matig, 2 = goed. */
export function verwerkWeer({ hourly }) {
  const lees = (grootheid, model, i) => hourly[`${grootheid}_${model}`]?.[i] ?? null;
  return hourly.time.flatMap((seconden, i) => {
    const alle = grootheid => gemiddelde(MODELLEN.map(m => lees(grootheid, m, i)));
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
    // KNMI telt dubbel: dat model is voor Nederland het fijnst
    const wolk = gemiddelde([...modellen, ...modellen.filter(m => m === KNMI)].map(m => perModel[m]));
    const zicht = lees('visibility', KNMI, i);
    const uur = {
      t: seconden * 1000,
      wolk,
      perModel,
      windstoot: alle('wind_gusts_10m') ?? 0,
      temperatuur: alle('temperature_2m'),
      dauwpunt: alle('dew_point_2m'),
      regen: Math.max(lees('precipitation', KNMI, i) ?? 0, alle('precipitation') ?? 0) >= GRENS.regen,
      mist: zicht != null && zicht < GRENS.mist,
    };
    const onbruikbaar = uur.regen || uur.mist || uur.windstoot > GRENS.windstoot || wolk > GRENS.bewolkt;
    return [{ ...uur, staat: onbruikbaar ? 0 : wolk > GRENS.helder ? 1 : 2 }];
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

export const TE_BEWOLKT = 'het is te bewolkt';
function redenVanNee(uren) {
  const meer = (test, deel) => uren.filter(test).length > uren.length * deel;
  if (uren.filter(u => u.wolk <= GRENS.bewolkt).length < 2) return TE_BEWOLKT;
  if (meer(u => u.regen, 1 / 2)) return 'er valt te veel regen';
  if (meer(u => u.mist, 1 / 2)) return 'er hangt mist';
  if (meer(u => u.windstoot > GRENS.windstoot, 1 / 3)) return 'het waait te hard';
  return 'het klaart niet lang genoeg op';
}

/**
 * Oordeel over de donkere uren van een nacht die nog komen.
 * @returns null als er geen verwachting is; anders kan: 0 = nee, 1 = misschien, 2 = ja
 */
export function oordeelNacht(alleUren, periode, nu = Date.now()) {
  if (!periode) return { kan: 0, titel: 'Nee', reden: 'het wordt niet donker genoeg', uren: [], modellen: 0 };
  const uren = alleUren.filter(u => u.t > periode.van - UUR && u.t < periode.tot && u.t + UUR > nu);
  if (!uren.length) return null;

  const goed = langsteReeks(uren, 2);
  const matig = langsteReeks(uren, 1);
  let kan = goed.length >= 2 ? 2 : matig.length >= 2 ? 1 : 0;
  const reeks = kan === 2 ? goed : matig;

  const modellen = MODELLEN.filter(m => uren.some(u => m in u.perModel));
  const vindt = kan
    ? m => reeks.filter(u => (u.perModel[m] ?? 100) <= 40).length >= reeks.length / 2
    : m => uren.filter(u => (u.perModel[m] ?? 100) > GRENS.bewolkt).length >= uren.length / 2;
  const eens = modellen.filter(vindt).length;
  if (kan === 2 && eens < modellen.length / 2) kan = 1;

  const verschillen = uren
    .filter(u => u.temperatuur != null && u.dauwpunt != null)
    .map(u => u.temperatuur - u.dauwpunt);
  return {
    kan,
    titel: ['Nee', 'Misschien', 'Ja'][kan],
    reden: kan ? '' : redenVanNee(uren),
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
  const sleutel = `${plek.lat},${plek.lon}`;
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
