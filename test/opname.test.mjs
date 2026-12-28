import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fotosVan, isDubbel, losseOpnames, metHoofdfoto, normaliseer, uitImport } from '../js/model/opname.js';
import { leesTijd, uitHeader } from '../js/model/uitheader.js';

const STAPEL = 'Stacked_640_M 42_10.0s_IRCUT_20261220-010203.fit';

test('een Seestar-stapel: het tijdstip in de header is het einde', () => {
  const o = uitHeader(
    {
      OBJECT: 'M 42',
      'DATE-OBS': '2026-12-20T01:02:03.123456',
      EXPTIME: 10,
      STACKCNT: 640,
      RA: 83.8,
      DEC: -5.4,
      SITELAT: 52.12345,
    },
    STAPEL,
  );
  assert.equal(o.obj, 'M42');
  assert.equal(o.totaal, 6400);
  assert.equal(o.eind, Date.parse('2026-12-20T01:02:03.123Z'));
  assert.equal(o.start, o.eind - 6_400_000);
  assert.equal(o.geschat, true);
  assert.equal(o.los, false);
  assert.equal(o.lat, 52.12);
});

test('zonder objectnaam helpt de bestandsnaam, en anders de coördinaten', () => {
  assert.equal(uitHeader({}, STAPEL).obj, 'M42');
  const o = uitHeader({ RA: 83.8, DEC: -5.4 }, 'light_001.fit');
  assert.equal(o.obj, 'M42');
  assert.equal(o.geraden, true);
  assert.equal(o.los, true);
  assert.equal(uitHeader({}, 'x.fit').obj, '');
});

test('Siril bewaart begin en einde', () => {
  const o = uitHeader(
    { OBJECT: 'M31', EXPSTART: 2461395.25, EXPEND: 2461395.5, LIVETIME: 3600 },
    'resultaat.fit',
  );
  assert.equal(o.eind - o.start, 21_600_000);
  assert.equal(o.geschat, false);
});

test('tijden zijn UTC, tenzij er iets anders staat', () => {
  assert.equal(leesTijd('2026-12-20T01:00:00'), Date.parse('2026-12-20T01:00:00Z'));
  assert.equal(leesTijd('2026-12-20T01:00:00Z'), Date.parse('2026-12-20T01:00:00Z'));
  assert.equal(leesTijd('2026-12-20T01:00:00+01:00'), Date.parse('2026-12-20T00:00:00Z'));
  assert.equal(leesTijd('2026-12-20'), Date.parse('2026-12-20T00:00:00Z'));
  assert.equal(leesTijd('onzin'), null);
  assert.equal(leesTijd(undefined), null);
});

test('een oud record zonder nieuwe velden blijft bruikbaar', () => {
  const o = normaliseer('abc', { obj: 'M42', start: 10_000_000, totaal: 100, bestand: STAPEL, foto: 'f' });
  assert.equal(o.id, 'abc');
  assert.equal(o.geschat, true);
  assert.deepEqual(fotosVan(o), ['f']);
  assert.equal(normaliseer('x', {}).obj, 'Onbekend');
});

test('import controleert elk veld en behoudt onbekende velden', () => {
  assert.equal(uitImport(null), null);
  assert.equal(uitImport('tekst'), null);
  const o = uitImport({
    id: '../x',
    obj: 'M42',
    start: 'gisteren',
    exp: 10,
    foto: '<img>',
    versies: [null, { foto: 'v1', thumb: 'v2' }, { foto: 5 }],
    later: 'nieuw veld',
    object: { diep: 1 },
  });
  assert.match(o.id, /^[\w-]+$/);
  assert.equal(o.start, null);
  assert.equal(o.foto, null);
  assert.deepEqual(o.versies, [{ foto: 'v1', thumb: 'v2', op: null }]);
  assert.equal(o.later, 'nieuw veld');
  assert.equal('object' in o, false);
});

test('dubbele opnames', () => {
  const o = { obj: 'M42', start: 1e12, aantal: 5, bestand: 'a.fit' };
  assert.equal(isDubbel({ ...o }, [o]), true);
  assert.equal(isDubbel({ ...o, bestand: 'b.fit', start: 1e12 + 30_000 }, [o]), true);
  assert.equal(isDubbel({ ...o, bestand: 'b.fit', start: 1e12 + 90_000 }, [o]), false);
});

test('een eerdere versie als hoofdfoto: er gaat niets verloren en terugzetten kan', () => {
  const o = {
    foto: 'script',
    thumb: 's',
    ruw: 'r',
    ruwThumb: 'rt',
    versies: [
      { foto: 'wizard', thumb: 'w', op: 5 },
      { foto: 'oud', thumb: null },
    ],
  };
  const nieuw = metHoofdfoto(o, 0);
  assert.equal(nieuw.foto, 'wizard');
  assert.equal(nieuw.thumb, 'w');
  assert.deepEqual(nieuw.versies[0], { foto: 'script', thumb: 's', op: 5 });
  assert.deepEqual(new Set(fotosVan(nieuw)), new Set(fotosVan(o)));
  assert.deepEqual(metHoofdfoto(nieuw, 0), o);
  assert.equal(metHoofdfoto(o, 1).thumb, 'oud');
  assert.equal(o.foto, 'script');
  assert.equal(metHoofdfoto(o, 7), o);
  assert.equal(metHoofdfoto({ foto: 'a' }, 0).foto, 'a');
});

test("samengevoegde foto's tellen niet mee en overleven een import", () => {
  const samen = uitImport({ id: 'samen1', obj: 'M42', samen: 3, totaal: 900 });
  assert.equal(samen.samen, 3);
  assert.deepEqual(losseOpnames([{ id: 'a' }, samen]), [{ id: 'a' }]);
});
