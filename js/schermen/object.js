// Objectpagina: foto's, gegevens, belichtingsdoel, instellingen en acties voor één object.

import { $, el, meldFout, toast, vervang } from '../basis/dom.js';
import { icoon } from '../basis/iconen.js';
import { datumTekst, duurTekst, formatDatum, getalTekst, uurTekst } from '../basis/tekst.js';
import { kiesDoel, openFormulier, registreer, toonFoto, toonOpKaart } from '../basis/acties.js';
import { leesFoto, maakFotopaar } from '../beeld/foto.js';
import { OBJECT, SOORTEN } from '../hemel/catalogus.js';
import { afstand, donker, hoogsteStand, hoogte, maan, positie } from '../hemel/sterrenkunde.js';
import { koppelBewerking, meldBewerkingen } from '../model/bewerking.js';
import { eindVan, fotosVan, losseOpnames, metHoofdfoto } from '../model/opname.js';
import {
  belichtingVan,
  bijVerandering,
  doelStand,
  hemelobject,
  korteNaam,
  objectNaam,
  opnamesVan,
  staat,
  wisselWens,
} from '../model/staat.js';
import { bewaar, verwijder, wisFotosLater } from '../opslag/opslag.js';
import { adviesVoor, avond, goedeNacht, huidigeNacht, nachtVan } from '../plan/nachten.js';
import { versiesVan } from './fotoviewer.js';
import {
  cijferRing,
  doelBalk,
  doelTekst,
  feit,
  fotoBeeld,
  fotoVak,
  instellingenBlok,
  nachtTekst,
  tijdvakTekst,
  vraagVorigeBewerking,
} from './onderdelen.js';

const venster = $('#d-object');
let objectId = null;
let opnameId = null;
let versie = 'nu';
let meerOpen = false;

function openObject(id, opname) {
  objectId = id;
  opnameId = opname ?? null;
  versie = 'nu';
  toon();
  if (venster.open) return;
  venster.showModal();
  venster.scrollTop = 0;
}
registreer({ openObject });
venster.addEventListener('close', () => (objectId = null));

const samen = (...delen) => delen.filter(Boolean).join(', ');
const paginaRij = (naam, waarde) => el('div', {}, el('dt', {}, naam), el('dd', {}, String(waarde)));

function toon() {
  if (!objectId) return;
  const opnames = opnamesVan(objectId);
  const opname = opnames.find(o => o.id === opnameId) || opnames[0];
  opnameId = opname?.id ?? null;
  const vast = OBJECT[objectId];
  $('#o-titel').textContent = korteNaam(objectId);
  $('#o-sub').textContent = samen(
    vast && SOORTEN[vast.t],
    vast?.naam && vast.id,
    opnames.length > 1 && `${losseOpnames(opnames).length} opnames, ${duurTekst(belichtingVan(objectId))}`,
  );
  toonFotos(opname);
  toonStrook(opnames);
  $('#o-info').replaceChildren(...(opname ? opnameInfo(opname) : []));
  toonDoel();
  toonPlan();
  toonKnoppen(opname);
}

// ---------- foto's

function toonFotos(opname) {
  const versies = opname ? versiesVan(opname) : [];
  const gekozen = versies.find(v => v.sleutel === versie) || versies[0];
  versie = gekozen?.sleutel ?? 'nu';
  const groot = $('#o-groot');
  groot.hidden = !gekozen;
  $('#o-keuze').hidden = versies.length < 2;
  if (!gekozen) {
    delete groot.dataset.foto;
    return groot.replaceChildren();
  }

  const vergroot = vergelijken => () => toonFoto(opname, { sleutel: versie, vergelijken });
  // alleen opnieuw laden als het een andere foto is, of als het laden vorige keer mislukte
  if (groot.dataset.foto !== gekozen.foto || !groot.querySelector('img')) {
    groot.dataset.foto = gekozen.foto;
    const alt = `${objectNaam(opname.obj)}, ${datumTekst(opname.start)}`;
    groot.replaceChildren(
      el(
        'button',
        { 'aria-label': 'Foto op volledig scherm' },
        fotoBeeld(gekozen.foto, alt, {
          direct: true,
          vervanging: 'Deze foto is nu niet op te halen. Controleer je verbinding.',
        }),
      ),
    );
  }
  groot.firstElementChild.onclick = vergroot(false);
  const kies = sleutel => () => {
    versie = sleutel;
    toon();
  };
  const meer = versies.length > 1;
  vervang(
    $('#o-keuze'),
    ...(meer ? versies : []).map(v =>
      el('button', { 'aria-pressed': String(v === gekozen), onclick: kies(v.sleutel) }, v.naam),
    ),
    meer && el('button', { class: 'kaal', onclick: vergroot(true) }, 'Vergelijken'),
    typeof versie === 'number' &&
      el('button', { onclick: () => maakHoofdfoto(opname, versie).catch(meldFout) }, 'Maak hoofdfoto'),
  );
}

async function maakHoofdfoto(opname, nr) {
  await bewaar('opnames/' + opname.id, metHoofdfoto(opname, nr));
  versie = 'nu';
  toast('Hoofdfoto gewijzigd', {
    actie: () => bewaar('opnames/' + opname.id, opname).catch(meldFout),
  });
}

function toonStrook(opnames) {
  $('#o-strook').hidden = opnames.length < 2;
  const knoppen = opnames.map(o =>
    el(
      'button',
      { 'aria-pressed': String(o.id === opnameId), onclick: () => openObject(objectId, o.id) },
      fotoVak(o.thumb, ''),
      o.samen ? `${o.samen} nachten` : datumTekst(o.start),
      el('br'),
      duurTekst(o.totaal),
    ),
  );
  vervang($('#o-strook'), ...knoppen);
}

// ---------- gegevens van de opname

function opnameInfo(o) {
  const object = hemelobject(o.obj);
  const plek = { lat: o.lat ?? staat.plek.lat, lon: o.lon ?? staat.plek.lon };
  const eind = eindVan(o);
  const rijen = [];
  let wanneer = 'Onbekend';
  if (o.samen) wanneer = `${o.samen} nachten samengevoegd, laatste ${datumTekst(o.start)}`;
  else if (o.start) {
    const midden = (o.start + eind) / 2;
    const m = maan(midden);
    wanneer = `${datumTekst(o.start)}, ${o.geschat ? 'ongeveer ' : ''}${uurTekst(o.start)}`;
    if (eind - o.start > 300_000) wanneer += ' tot ' + uurTekst(eind);
    let maanTekst = `${Math.round(m.licht * 100)}% verlicht`;
    if (hoogte(m, midden, plek) < 0) maanTekst += ', onder de horizon';
    else if (object) maanTekst += `, op ${Math.round(afstand(m, positie(object, midden)))}° afstand`;
    rijen.push(['Maan', maanTekst]);
    if (object) rijen.push(['Hoogte', `${Math.round(hoogte(object, midden, plek))}°`]);
  }
  const reeks = o.aantal && o.exp ? `, ${o.aantal}\u00a0×\u00a0${getalTekst(o.exp)}\u00a0s` : '';
  const gevuld = lijst => lijst.filter(([, waarde]) => waarde);
  const tabel = lijst => el('dl', {}, ...gevuld(lijst).map(([naam, waarde]) => paginaRij(naam, waarde)));
  const meer = gevuld([
    ...rijen,
    ['Magnitude', OBJECT[o.obj] && getalTekst(OBJECT[o.obj].mag)],
    ['Bortle-klasse', o.bortle],
    ['Sensor', o.temp != null && getalTekst(o.temp) + ' °C'],
  ]);
  const uitklap = el(
    'details',
    { class: 'uitklap', open: meerOpen },
    el('summary', {}, 'Meer gegevens'),
    tabel(meer),
  );
  uitklap.ontoggle = () => (meerOpen = uitklap.open);
  return [
    ...(o.notitie ? [el('p', { class: 'notitie' }, o.notitie)] : []),
    tabel([
      ['Vastgelegd', wanneer],
      ['Belichting', duurTekst(o.totaal) + reeks],
      ['Filter', o.filter],
      ['Locatie', o.plek],
      ['Bewerking', o.bewerking],
      ['Waardering', o.ster && '★'.repeat(o.ster)],
    ]),
    ...(meer.length ? [uitklap] : []),
  ];
}

// ---------- plannen

function toonDoel() {
  const id = objectId;
  const stand = doelStand(id);
  vervang(
    $('#o-doel'),
    icoon('doel'),
    el('span', {}, stand ? doelTekst(stand) : 'Belichtingsdoel'),
    el('button', { class: 'kaal', onclick: () => kiesDoel(id) }, stand ? 'Aanpassen' : 'Instellen'),
    stand && doelBalk(stand),
  );
}

/** Maand waarin een object midden in de nacht het hoogst staat; grijze nachten tellen niet mee. */
function besteMaand(object) {
  const nu = new Date();
  let beste = null;
  for (let i = 0; i < 12; i++) {
    const dag = new Date(nu.getFullYear(), nu.getMonth() + i, 15, 12);
    const periode = donker(dag, staat.plek);
    if (!periode || periode.grijs) continue;
    const h = hoogte(object, (periode.van + periode.tot) / 2, staat.plek);
    if (!beste || h > beste.h) beste = { h, dag };
  }
  return beste && formatDatum(beste.dag, { month: 'long' });
}

function toonPlan() {
  const vak = $('#o-inst');
  const object = hemelobject(objectId);
  const vast = OBJECT[objectId];
  if (!object) return vak.replaceChildren();
  if (90 - Math.abs(staat.plek.lat - object.dec) < 5) {
    return vak.replaceChildren(
      el('p', { class: 'zacht' }, `Komt in ${staat.plek.naam} niet boven de horizon.`),
    );
  }
  const dag = avond();
  const { periode, nacht } = nachtVan(dag);
  const top = hoogsteStand(object, periode, staat.plek);
  const maand = besteMaand(object);
  const A = vast && adviesVoor(vast, nacht);
  const titel =
    dag === huidigeNacht()
      ? 'Vannacht'
      : formatDatum(dag, { weekday: 'long', day: 'numeric', month: 'long' });
  vervang(
    vak,
    el(
      'div',
      { class: 'kopregel' },
      el('h3', {}, titel[0].toUpperCase() + titel.slice(1)),
      A && cijferRing(A.blok ? A.cijfer : null),
    ),
    el(
      'div',
      { class: 'feiten' },
      top.hoogte > 10
        ? feit('hoogte', `${Math.round(top.hoogte)}° om ${uurTekst(top.t)}`, 'hoogste stand')
        : feit('hoogte', 'Te laag'),
      A?.blok && feit('klok', tijdvakTekst(A.blok), 'beste tijd'),
      vast && feit('ster', nachtTekst(goedeNacht(vast)), 'goede nacht'),
      maand && feit('kalender', maand[0].toUpperCase() + maand.slice(1), 'beste maand'),
    ),
    ...(A ? [el('h3', {}, 'Instellingen'), ...instellingenBlok(vast, A)] : []),
  );
}

// ---------- acties

let opnameVoorFoto = null;

const actie = (teken, tekst, onclick, extra = {}) =>
  el('button', { class: 'actie', onclick, ...extra }, icoon(teken), tekst);

function toonKnoppen(opname) {
  const id = objectId;
  const opLijst = staat.wensen.has(id);
  const kiesFoto = () => {
    opnameVoorFoto = opname.id;
    $('#o-file').click();
  };
  const naarKaart = () => {
    venster.close();
    toonOpKaart(id);
  };
  vervang(
    $('#o-knoppen'),
    opname && actie('foto', opname.bewerkt ? 'Nieuwe bewerking' : 'Bewerkte foto', kiesFoto),
    opname && actie('potlood', 'Aanpassen', () => openFormulier(opname)),
    actie('plus', 'Opname', () => openFormulier(null, id)),
    OBJECT[id] &&
      actie('ster', opLijst ? 'Op je lijst' : 'Op lijst', () => wisselWens(id).catch(meldFout), {
        'aria-pressed': String(opLijst),
      }),
    hemelobject(id) && staat.scherm === 'hemelkaart' && actie('kaart', 'Op kaart', naarKaart),
    opname && actie('prullenbak', 'Verwijderen', () => verwijderOpname(opname)),
  );
}

$('#o-file').onchange = async e => {
  const bestand = e.target.files[0];
  e.target.value = '';
  const zoek = () => staat.opnames.find(o => o.id === opnameVoorFoto);
  if (!bestand || !zoek()) return;
  const hoe = zoek().bewerkt ? await vraagVorigeBewerking() : 'beide';
  if (!hoe) return;
  toast('Foto wordt verwerkt', { blijf: true });
  try {
    const fotopaar = await maakFotopaar(await leesFoto(bestand));
    const opname = zoek(); // kan intussen op een ander apparaat zijn aangepast
    if (!opname) throw Error('deze opname bestaat niet meer');
    const koppeling = await koppelBewerking(opname, fotopaar, hoe);
    versie = 'nu';
    meldBewerkingen(hoe === 'vervang' ? 'Bewerkte foto vervangen' : 'Bewerkte foto bewaard', [koppeling]);
  } catch (fout) {
    meldFout(fout);
  }
};

async function verwijderOpname(opname) {
  try {
    await verwijder('opnames/' + opname.id);
    if (opnamesVan(opname.obj).every(o => o.id === opname.id)) venster.close();
    const fotos = wisFotosLater(fotosVan(opname));
    toast('Opname verwijderd', {
      afloop: fotos.nu,
      actie() {
        fotos.annuleer();
        bewaar('opnames/' + opname.id, opname).catch(meldFout);
      },
    });
  } catch (e) {
    meldFout(e);
  }
}

bijVerandering(() => venster.open && toon());
