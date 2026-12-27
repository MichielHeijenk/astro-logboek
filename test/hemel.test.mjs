import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGUS, OBJECT, STERRENBEELDEN } from '../js/hemel/catalogus.js';
import {
  herkenObject,
  normaliseerNaam,
  objectBij,
  objectUitBestandsnaam,
  zoekObjecten,
} from '../js/hemel/objecten.js';
import {
  azimut,
  donker,
  hoogte,
  isHaalbaar,
  isVrij,
  maan,
  vanHorizon,
  sterrentijd,
} from '../js/hemel/sterrenkunde.js';

const UTRECHT = { naam: 'Utrecht', lat: 52.09, lon: 5.12, horizon: null };
const om = tekst => Date.parse(tekst);
const ongeveer = (a, b, marge) =>
  assert.ok(Math.abs(a - b) <= marge, `${a} wijkt meer dan ${marge} af van ${b}`);

test('namen worden op één manier geschreven', () => {
  const gevallen = {
    'm 042': 'M42',
    M_42: 'M42',
    'NGC 224': 'M31',
    ngc0224: 'M31',
    'Sh2-142': 'NGC7380',
    'SH 2 101': 'SH2-101',
    'B 33': 'IC434',
    NGC6992: 'NGC6992',
    Maan: 'Maan',
    'C/2023 A3': 'C/2023 A3',
    unknown: '',
    '': '',
    M200: 'M200',
  };
  for (const [invoer, uit] of Object.entries(gevallen)) assert.equal(normaliseerNaam(invoer), uit, invoer);
});

test('alleen een volledige naam wordt herkend bij het bewaren', () => {
  assert.equal(herkenObject('Orionnevel'), 'M42');
  assert.equal(herkenObject('M42 Orionnevel'), 'M42');
  assert.equal(herkenObject('orion nevel'), 'M42');
  assert.equal(herkenObject('Zon'), 'Zon');
  assert.equal(herkenObject('Maan'), 'Maan');
});

test('zoeken vindt ook een deel van een naam en eigen objecten', () => {
  assert.ok(zoekObjecten('zonne').includes('M63'));
  assert.deepEqual(zoekObjecten('C/2023', ['C/2023 A3']), ['C/2023 A3']);
  assert.deepEqual(zoekObjecten('xx'), []);
});

test('object uit een bestandsnaam', () => {
  const gevallen = {
    'IC405_bewerkt.jpg': 'IC405',
    'Stacked_640_M 42_10.0s_IRCUT_20261220-010203.fit': 'M42',
    'orionnevel.png': 'M42',
    'M_20261220.jpg': '',
    'IMG_1234.jpg': '',
    'NGC 7000 (1).tif': 'NGC7000',
    'vakantie.jpg': '',
  };
  for (const [naam, uit] of Object.entries(gevallen)) assert.equal(objectUitBestandsnaam(naam), uit, naam);
});

test('object bij coördinaten', () => {
  assert.equal(objectBij(83.8, -5.4), 'M42');
  assert.equal(objectBij(200, -80), '');
  assert.equal(objectBij(null, null), '');
});

test('de catalogus is compleet', () => {
  assert.equal(CATALOGUS.filter(o => o.m).length, 110);
  assert.equal(new Set(CATALOGUS.map(o => o.id)).size, CATALOGUS.length);
  for (const o of CATALOGUS)
    assert.ok(o.ra >= 0 && o.ra < 360 && Math.abs(o.dec) <= 90 && isFinite(o.mag), o.id);
  for (const b of STERRENBEELDEN)
    for (const reeks of b.l) for (const s of reeks) assert.ok(b.p[s], b.naam + s);
});

test('maanfasen kloppen met de almanak', () => {
  assert.ok(maan(om('2026-08-12T17:37Z')).licht < 0.005); // zonsverduistering
  assert.ok(maan(om('2026-12-24T01:28Z')).licht > 0.99);
  assert.equal(maan(om('2026-12-18T12:00Z')).wassend, true);
  assert.equal(maan(om('2026-12-28T12:00Z')).wassend, false);
});

test('Orion staat in december rond middernacht in het zuiden', () => {
  const t = om('2026-12-20T23:15Z');
  ongeveer(hoogte(OBJECT.M42, t, UTRECHT), 90 - 52.09 - 5.4, 1);
  ongeveer(azimut(OBJECT.M42, t, UTRECHT), 180, 8);
});

test('van richting en hoogte naar de hemel en terug', () => {
  const t = om('2027-02-01T20:00Z');
  for (const [az, h] of [
    [10, 20],
    [100, 45],
    [200, 5],
    [300, 70],
  ]) {
    const { dec, uurhoek } = vanHorizon(az, h, UTRECHT.lat);
    const o = { ra: sterrentijd(t, UTRECHT.lon) - uurhoek, dec };
    ongeveer(hoogte(o, t, UTRECHT), h, 1e-6);
    ongeveer(azimut(o, t, UTRECHT), az, 1e-6);
  }
});

test('donkere uren door het jaar', () => {
  const uren = p => (p.tot - p.van) / 3_600_000;
  const winter = donker(new Date(2026, 11, 20), UTRECHT);
  assert.ok(uren(winter) > 11 && !winter.grijs);
  assert.equal(donker(new Date(2027, 5, 21), UTRECHT).grijs, true);
  assert.equal(donker(new Date(2027, 5, 21), { ...UTRECHT, lat: 66 }), null);
  for (const dag of [
    new Date(2027, 2, 27),
    new Date(2027, 2, 28),
    new Date(2027, 9, 30),
    new Date(2027, 9, 31),
  ]) {
    const p = donker(dag, UTRECHT);
    assert.ok(p.van > +dag && p.tot > p.van, 'rond de klokwissel');
  }
});

test('de eigen horizon telt mee', () => {
  const horizon = Array.from({ length: 72 }, (_, i) => (i >= 18 && i <= 54 ? 60 : 0)); // zuidkant dicht
  const plek = { ...UTRECHT, horizon };
  assert.equal(isVrij(50, 180, plek), false);
  assert.equal(isVrij(50, 0, plek), true);
  assert.equal(isVrij(27, 0, plek), true);
  assert.equal(isVrij(27, 0, UTRECHT), false);
  assert.equal(isHaalbaar(OBJECT.M42, UTRECHT), true);
  assert.equal(isHaalbaar(OBJECT.M42, plek), false);
  assert.equal(isHaalbaar(OBJECT.M7, UTRECHT), false);
});
