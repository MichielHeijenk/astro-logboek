process.env.TZ = 'Europe/Amsterdam';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maakBrowser, NepGithub } from './nep.mjs';
maakBrowser(new NepGithub());
const { CATALOGUS, OBJECT } = await import('../js/hemel/catalogus.js');
const { donker } = await import('../js/hemel/sterrenkunde.js');
const { advies, maakNacht, maakPlanning } = await import('../js/plan/advies.js');
const { MODELLEN, oordeelNacht, regenTussen, verwerkWeer } = await import('../js/plan/weer.js');
const { avondSleutel, huidigeNacht, nachtVan } = await import('../js/plan/nachten.js');
const { datumSleutel, nachtSleutel, duurTekst } = await import('../js/basis/tekst.js');

const PLEK = { naam: 'Utrecht', lat: 52.09, lon: 5.12, horizon: null };
const winter = donker(new Date(2026, 11, 9), PLEK); // nieuwe maan
const nacht = maakNacht(winter, PLEK);
const uur = 3_600_000;

/** Nagemaakt antwoord van Open-Meteo: elk uur dezelfde waarden, met uitzonderingen per uur. */
function weer(periode, { wolk = 0, stoot = 10, regen = 0, zicht = 20_000, wind = 10, dauwpunt = 3 } = {}) {
  const hourly = { time: [] };
  for (let t = periode.van - 3 * uur; t < periode.tot + 3 * uur; t += uur)
    hourly.time.push(Math.floor(t / uur) * 3600);
  const zet = (naam, w) => {
    for (const m of MODELLEN) {
      hourly[`${naam}_${m}`] = hourly.time.map((_, i) => (typeof w === 'function' ? w(i, m) : w));
    }
  };
  for (const laag of ['', '_low', '_mid', '_high'])
    zet('cloud_cover' + laag, laag === '_low' || !laag ? wolk : 0);
  zet('wind_gusts_10m', stoot);
  zet('precipitation', regen);
  zet('visibility', zicht);
  zet('temperature_2m', 5);
  zet('dew_point_2m', dauwpunt);
  zet('wind_speed_10m', wind);
  return verwerkWeer({ hourly });
}
const oordeel = opties => oordeelNacht(weer(winter, opties), winter, 0);

test('Orion scoort hoog in een heldere winternacht', () => {
  const A = advies(OBJECT.M42, nacht, PLEK);
  assert.ok(A.cijfer > 8);
  assert.equal(A.metFilter, true);
  assert.equal(A.seconden, 10);
  assert.equal(A.minuten, 60);
  assert.ok(A.blok.van >= winter.van && A.blok.tot <= winter.tot + 600_000);
});

test('elk advies heeft geldige waarden, met en zonder blok', () => {
  for (const o of CATALOGUS) {
    for (const n of [nacht, maakNacht(null, PLEK)]) {
      const A = advies(o, n, PLEK);
      assert.ok(A.cijfer >= 1 && A.cijfer <= 10, o.id);
      assert.ok([10, 20, 30].includes(A.seconden), o.id);
      for (const [naam, score] of A.delen) assert.ok(score >= 0 && score <= 1, `${o.id} ${naam}`);
      assert.doesNotMatch(A.tips.join(' '), /undefined|NaN/);
    }
  }
});

test('een eigen doel bepaalt de resterende tijd', () => {
  assert.equal(advies(OBJECT.M42, nacht, PLEK, { resterend: 37 }).minuten, 40);
  assert.equal(advies(OBJECT.M42, nacht, PLEK, { resterend: 3 }).minuten, 20);
});

test('de planning overlapt niet en heeft hooguit vier doelen', () => {
  const lijst = CATALOGUS.map(o => ({ o, A: advies(o, nacht, PLEK) }))
    .filter(x => x.A.blok)
    .sort((a, b) => b.A.cijfer - a.A.cijfer);
  const planning = maakPlanning(nacht, lijst);
  assert.ok(planning.length >= 2 && planning.length <= 4);
  for (let i = 1; i < planning.length; i++) assert.ok(planning[i].van - planning[i - 1].tot >= 600_000 - 1);
  assert.deepEqual(maakPlanning(maakNacht(null, PLEK), []), []);
});

test('voorbije tijdvakken vallen weg, en na afloop blijft er niets over', () => {
  const midden = (winter.van + winter.tot) / 2;
  assert.ok(maakNacht(winter, PLEK, null, midden).vakken[0].t >= midden - 300_000);
  assert.equal(maakNacht(winter, PLEK, null, winter.tot + uur).vakken.length, 0);
});

test('weer: helder, bewolkt, regen, mist en wind', () => {
  assert.equal(oordeel().kan, 2);
  assert.equal(oordeel({ wolk: 40 }).kan, 1);
  assert.match(oordeel({ wolk: 95 }).reden, /Bewolkt/);
  assert.match(oordeel({ regen: 1 }).reden, /Regen/);
  assert.match(oordeel({ zicht: 300 }).reden, /Mist/);
  assert.equal(oordeel({ stoot: 70 }).kan, 2); // de telescoop staat stevig
  assert.match(oordeel({ stoot: 80 }).reden, /wind/);
  assert.equal(oordeel({ wolk: i => (i === 6 ? 10 : 90) }).kan, 0); // één helder uur is te kort
  assert.equal(oordeelNacht([], winter, 0), null);
  assert.equal(oordeelNacht([], null).kan, 0);
});

test('de modellen stemmen per uur, in plaats van een gemiddelde', () => {
  const [knmi, icon, ecmwf, frans] = MODELLEN;
  const bewolktBij = (...wie) => oordeel({ wolk: (_, m) => (wie.includes(m) ? 100 : 0) });
  assert.equal(bewolktBij(icon).kan, 2); // een enkele afwijker telt niet
  assert.equal(bewolktBij(knmi).kan, 1); // zonder KNMI geen stellig oordeel
  assert.equal(bewolktBij(icon, ecmwf).kan, 1);
  assert.equal(bewolktBij(knmi, icon, ecmwf).kan, 0);
  assert.equal(bewolktBij(icon, ecmwf, frans).eens, 2);
});

test('zonder KNMI, verder vooruit, is het oordeel voorzichtiger', () => {
  const w = oordeel({ wolk: (_, m) => (m === MODELLEN[0] ? null : 0) });
  assert.equal(w.kan, 2);
  assert.equal(w.titel, 'Kansrijk');
  assert.equal(w.modellen, MODELLEN.length - 1);
});

test('vochtige, windstille lucht kan mist geven', () => {
  const w = oordeel({ dauwpunt: 4.5, wind: 3 });
  assert.equal(w.kan, 1);
  assert.equal(w.nevel, true);
});

test('regen geldt voor het uur vóór het tijdstip', () => {
  const uren = weer(winter, { regen: i => (i === 6 ? 1 : 0) });
  assert.deepEqual(
    uren.flatMap((u, i) => (u.regen ? [i] : [])),
    [5],
  );
});

test('regenwaarschuwing: verwacht, kans of droog', () => {
  const [knmi, icon, ecmwf] = MODELLEN;
  const regen = (...wie) => {
    const uren = weer(winter, { regen: (i, m) => (i === 8 && wie.includes(m) ? 0.2 : 0) });
    return { uren, r: regenTussen(uren, winter.van, winter.tot, 0) };
  };
  const zeker = regen(knmi);
  assert.equal(zeker.r.zeker, zeker.uren[7].t);
  assert.equal(zeker.uren[7].staat, 0);
  const kans = regen(icon, ecmwf);
  assert.deepEqual([kans.r.zeker, kans.r.kans], [null, kans.uren[7].t]);
  assert.equal(kans.uren[7].staat, 1);
  assert.equal(regen(icon).r.kans, null);
  assert.equal(regenTussen(zeker.uren, winter.van, winter.tot, zeker.uren[8].t).kans, null); // voorbij
  assert.equal(regenTussen([], winter.van, winter.tot, 0), null);
});

test('bij bewolking vallen alleen de bewolkte uren uit het plan', () => {
  const uren = weer(winter, { wolk: i => (i < 9 ? 95 : 5) });
  const { vakken } = maakNacht(winter, PLEK, uren);
  assert.ok(vakken.length > 0 && vakken.length < nacht.vakken.length);
  assert.ok(vakken.every(v => v.wolk < 55));
});

test('welke nacht is het nu?', t => {
  t.mock.timers.enable({ apis: ['Date'] });
  const gevallen = [
    [new Date(2026, 11, 20, 16, 0), '2026-12-20'],
    [new Date(2026, 11, 20, 23, 59), '2026-12-20'],
    [new Date(2026, 11, 21, 0, 1), '2026-12-20'],
    [new Date(2026, 11, 21, 5, 0), '2026-12-20'],
    [new Date(2026, 11, 21, 7, 30), '2026-12-21'], // het is al licht
    [new Date(2026, 11, 21, 11, 0), '2026-12-21'],
    [new Date(2027, 5, 21, 2, 0), '2027-06-20'],
    [new Date(2027, 5, 21, 4, 30), '2027-06-21'],
    [new Date(2027, 2, 28, 3, 30), '2027-03-27'], // nacht van de zomertijd
  ];
  for (const [nu, verwacht] of gevallen) {
    t.mock.timers.setTime(+nu);
    assert.equal(datumSleutel(huidigeNacht()), verwacht, String(nu));
    assert.equal(avondSleutel(), verwacht);
  }
});

test('een nacht uit het verleden is nog helemaal te bekijken', () => {
  const n = nachtVan(+new Date(2024, 11, 20, 12));
  assert.ok(n.nacht.vakken.length > 60);
});

test('avond en duur als tekst', () => {
  assert.equal(nachtSleutel(new Date(2026, 11, 21, 1)), '2026-12-20');
  assert.equal(nachtSleutel(new Date(2027, 0, 1, 1)), '2026-12-31');
  assert.equal(nachtSleutel(new Date(2027, 2, 28, 11, 59)), '2027-03-27');
  assert.equal(duurTekst(7199), '2 u');
  assert.equal(duurTekst(45), '45 s');
  assert.equal(duurTekst(8820), '2 u 27 min');
  assert.equal(duurTekst(null), 'Onbekend');
});
