// Opslag en synchronisatie: hier mag nooit een opname verloren gaan.

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { maakBrowser, NepGithub } from './nep.mjs';

const github = new NepGithub();
maakBrowser(github);
// een bestaand apparaat met versie 15: gekoppeld, zonder 'gh-laatste'
localStorage.setItem('gh-repo', 'ik/astro-data');
localStorage.setItem('gh-token', 'oud');
const db = await import('../js/opslag/db.js');
const { bewaar, bewaarFoto, veiligeSleutel, verwijder, volg, wisFotos } =
  await import('../js/opslag/opslag.js');
const sync = await import('../js/opslag/sync.js');

let status;
sync.startSync({ bijStatus: s => (status = s), bijWijziging() {} });
const hier = id => db.lees('docs', 'opnames/' + id);
const daar = id => github.lees(`data/opnames/${id}.json`);
const wachtend = () => db.sleutels('rij');
const koppel = (repo = 'ik/astro-data') => sync.koppel(repo, 'nieuw').then(() => sync.sync());

beforeEach(async () => {
  github.bestanden.clear();
  github.weiger.clear();
  Object.assign(github, { sleutelGeldig: true, online: true, prive: true, tussendoor: async () => {} });
  github.zet('logboek.json', { versie: 1 });
  await db.transactie(['docs', 'blobs', 'rij', 'sha'], 'readwrite', vak => {
    for (const naam of ['docs', 'blobs', 'rij', 'sha']) vak(naam).clear();
  });
  localStorage.setItem('gh-repo', 'ik/astro-data');
  localStorage.setItem('gh-laatste', 'ik/astro-data');
});

test('een nieuwe opname komt in GitHub en de rij raakt leeg', async () => {
  await bewaar('opnames/a', { obj: 'M42' });
  await sync.sync();
  assert.equal(daar('a').obj, 'M42');
  assert.ok(daar('a').bijgewerkt > 0);
  assert.deepEqual(await wachtend(), []);
  assert.equal(status.klaar, true);
});

test('wijzigingen en verwijderingen van een ander apparaat komen binnen', async () => {
  github.zet('data/opnames/a.json', { obj: 'M31' });
  github.zet('data/opnames/b.json', { obj: 'M33' });
  await sync.sync();
  github.zet('data/opnames/a.json', { obj: 'M45' });
  github.bestanden.delete('data/opnames/b.json');
  await sync.sync();
  assert.equal((await hier('a')).obj, 'M45');
  assert.equal(await hier('b'), undefined);
});

test('opnieuw koppelen met een nieuwe sleutel overschrijft niets en haalt niets terug', async () => {
  await bewaar('opnames/a', { obj: 'M42', notitie: 'oud' });
  await bewaar('opnames/b', { obj: 'M31' });
  await bewaar('opnames/c', { obj: 'M33' });
  await sync.sync();
  github.sleutelGeldig = false;
  await bewaar('opnames/c', { obj: 'M33', notitie: 'hier gewijzigd' });
  await sync.sync();
  assert.equal(status.sleutelFout, true);
  assert.deepEqual(await wachtend(), ['data/opnames/c.json']);
  // intussen op een ander apparaat
  github.zet('data/opnames/a.json', { obj: 'M42', notitie: 'daar gewijzigd' });
  github.bestanden.delete('data/opnames/b.json');
  github.sleutelGeldig = true;
  await koppel();
  assert.equal((await hier('a')).notitie, 'daar gewijzigd');
  assert.equal(daar('a').notitie, 'daar gewijzigd');
  assert.equal(await hier('b'), undefined);
  assert.equal(daar('b'), undefined);
  assert.equal(daar('c').notitie, 'hier gewijzigd');
});

test('eerste koppeling voegt samen: het nieuwste blijft', async () => {
  localStorage.removeItem('gh-laatste');
  localStorage.removeItem('gh-repo');
  await bewaar('opnames/alleenhier', { obj: 'M1' });
  await bewaar('opnames/nieuwerhier', { obj: 'M2', notitie: 'hier' });
  await bewaar('opnames/nieuwerdaar', { obj: 'M3', notitie: 'hier' });
  github.zet('data/opnames/nieuwerhier.json', { obj: 'M2', notitie: 'daar', bijgewerkt: 5 });
  github.zet('data/opnames/nieuwerdaar.json', { obj: 'M3', notitie: 'daar', bijgewerkt: 9e15 });
  github.zet('data/opnames/alleendaar.json', { obj: 'M4' });
  await koppel();
  assert.equal(daar('alleenhier').obj, 'M1');
  assert.equal(daar('nieuwerhier').notitie, 'hier');
  assert.equal((await hier('nieuwerdaar')).notitie, 'daar');
  assert.equal(daar('nieuwerdaar').notitie, 'daar');
  assert.equal((await hier('alleendaar')).obj, 'M4');
  assert.deepEqual(await wachtend(), []);
});

test('een openbare repository wordt geweigerd en de koppeling blijft zoals hij was', async () => {
  github.prive = false;
  await assert.rejects(sync.koppel('ik/openbaar', 'x'), /openbaar/);
  assert.equal(sync.instelling.repo, 'ik/astro-data');
});

test('een wijziging tijdens het ophalen gaat niet verloren', async () => {
  github.zet('data/opnames/a.json', { obj: 'M42', notitie: 'een' });
  await sync.sync();
  // op een ander apparaat verwijderd, terwijl hier net iets wordt aangepast
  github.bestanden.delete('data/opnames/a.json');
  github.tussendoor = async (methode, pad) => {
    if (!pad.startsWith('/git/trees/')) return;
    github.tussendoor = async () => {};
    await bewaar('opnames/a', { obj: 'M42', notitie: 'twee' });
  };
  await sync.sync();
  assert.equal((await hier('a')).notitie, 'twee');
  assert.equal(daar('a').notitie, 'twee');
});

test('een wijziging tijdens het versturen wordt daarna alsnog verstuurd', async () => {
  await bewaar('opnames/a', { obj: 'M42', notitie: 'een' });
  github.tussendoor = async methode => {
    if (methode !== 'PUT') return;
    github.tussendoor = async () => {};
    await bewaar('opnames/a', { obj: 'M42', notitie: 'twee' });
  };
  await sync.sync();
  assert.deepEqual(await wachtend(), ['data/opnames/a.json']);
  await sync.sync();
  assert.equal(daar('a').notitie, 'twee');
});

test('één geweigerd bestand houdt de rest niet tegen', async () => {
  for (const id of ['a', 'b', 'c']) await bewaar('opnames/' + id, { obj: 'M42' });
  github.weiger.set('data/opnames/b.json', 413);
  await sync.sync();
  assert.ok(daar('a') && daar('c'));
  assert.deepEqual(await wachtend(), ['data/opnames/b.json']);
  assert.equal(status.fout, true);
  github.weiger.clear();
  await sync.sync();
  assert.ok(daar('b'));
});

test('een kapot bestand in GitHub houdt de rest niet tegen', async () => {
  github.zet('data/opnames/a.json', '{kapot');
  github.zet('data/opnames/b.json', { obj: 'M31' });
  await sync.sync();
  assert.equal((await hier('b')).obj, 'M31');
});

test('zonder verbinding blijft alles bewaard en gaat het later alsnog mee', async () => {
  github.online = false;
  await bewaar('opnames/a', { obj: 'M42' });
  await sync.sync();
  assert.match(status.tekst, /Geen verbinding\. 1 wijziging wacht/);
  github.online = true;
  await sync.sync();
  assert.equal(daar('a').obj, 'M42');
});

test('bij een conflict wint de laatst verstuurde wijziging', async () => {
  await bewaar('opnames/a', { obj: 'M42', notitie: 'een' });
  await sync.sync();
  github.zet('data/opnames/a.json', { obj: 'M42', notitie: 'ander' });
  await bewaar('opnames/a', { obj: 'M42', notitie: 'hier' });
  await sync.sync();
  assert.equal(daar('a').notitie, 'hier');
});

test('verwijderen werkt ook als het bestand daar al weg is', async () => {
  await bewaar('opnames/a', { obj: 'M42' });
  await sync.sync();
  github.bestanden.clear();
  await verwijder('opnames/a');
  await sync.sync();
  assert.deepEqual(await wachtend(), []);
});

test("foto's gaan voor de opname uit, en een foto in gebruik wordt nooit gewist", async () => {
  const id = await bewaarFoto(new Blob(['foto']));
  await bewaar('opnames/a', { obj: 'M42', foto: id, versies: [{ foto: 'v1' }] });
  await bewaarFoto(new Blob(['oud']), 'v1');
  github.verzoeken.length = 0;
  await sync.sync();
  const puts = github.verzoeken.filter(v => v.startsWith('PUT'));
  assert.ok(puts.at(-1).includes('data/opnames/a.json'));
  await wisFotos([id, 'v1']);
  assert.ok((await db.sleutels('blobs')).includes(id) && (await db.sleutels('blobs')).includes('v1'));
  await verwijder('opnames/a');
  await wisFotos([id, 'v1']);
  assert.deepEqual(await db.sleutels('blobs'), []);
});

test('volg geeft alleen de gevraagde verzameling', async () => {
  await bewaar('opnames/a', { obj: 'M42' });
  await bewaar('wensen/M31', { sinds: 1 });
  const rijen = await new Promise(klaar => volg('wensen', klaar));
  assert.deepEqual(
    rijen.map(([id]) => id),
    ['M31'],
  );
});

test('veiligeSleutel laat gewone namen staan en maakt vreemde namen uniek', () => {
  assert.equal(veiligeSleutel('M42'), 'M42');
  assert.equal(veiligeSleutel('SH2-142'), 'SH2-142');
  assert.match(veiligeSleutel('C/2023 A3'), /^[\w-]+$/);
  assert.notEqual(veiligeSleutel('C/2023 A3'), veiligeSleutel('C-2023 A3'));
});
