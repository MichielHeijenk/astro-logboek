// Objectpagina: foto's, gegevens, belichtingsdoel, instellingen en acties voor één object.

import { $, el, meldFout, toast, vervang } from '../basis/dom.js';
import { datumTekst, duurTekst, formatDatum, getalTekst, uurTekst } from '../basis/tekst.js';
import { kiesDoel, openFormulier, registreer, toonFoto, toonOpKaart } from '../basis/acties.js';
import { leesFoto, maakFotopaar } from '../beeld/foto.js';
import { OBJECT, SOORTEN } from '../hemel/catalogus.js';
import { afstand, donker, hoogsteStand, hoogte, maan, positie } from '../hemel/sterrenkunde.js';
import { koppelBewerking, meldBewerkingen } from '../model/bewerking.js';
import { eindVan, fotosVan } from '../model/opname.js';
import {
  belichtingVan,
  bijVerandering,
  doelStand,
  hemelobject,
  objectNaam,
  opnamesVan,
  staat,
} from '../model/staat.js';
import { bewaar, verwijder, wisFotosLater } from '../opslag/opslag.js';
import { oordeel } from '../plan/advies.js';
import { adviesVoor, avond, goedeNacht, nachtVan } from '../plan/nachten.js';
import { versiesVan } from './fotoviewer.js';
import {
  cijferTekst,
  doelBalk,
  doelTekst,
  fotoBeeld,
  fotoVak,
  instellingenBlok,
  lijstKnop,
  nachtTekst,
  vraagVorigeBewerking,
} from './onderdelen.js';

const venster = $('#d-object');
let objectId = null;
let opnameId = null;
let versie = 'nu';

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
  $('#o-titel').textContent = objectNaam(objectId);
  $('#o-sub').textContent =
    samen(
      vast && SOORTEN[vast.t],
      vast && 'magnitude ' + getalTekst(vast.mag),
      opnames.length &&
        `${opnames.length} ${opnames.length === 1 ? 'opname' : 'opnames'}, samen ${duurTekst(belichtingVan(objectId))}`,
    ) || 'Nog niet vastgelegd';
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
  $('#o-keuze').hidden = !gekozen;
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
    el('button', { onclick: vergroot(false) }, 'Volledig scherm'),
    meer && el('button', { onclick: vergroot(true) }, 'Vergelijken'),
  );
}

function toonStrook(opnames) {
  $('#o-strook').hidden = opnames.length < 2;
  const knoppen = opnames.map(o =>
    el(
      'button',
      { 'aria-pressed': String(o.id === opnameId), onclick: () => openObject(objectId, o.id) },
      fotoVak(o.thumb, ''),
      datumTekst(o.start),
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
  if (o.start) {
    const midden = (o.start + eind) / 2;
    const m = maan(midden);
    wanneer = `${datumTekst(o.start)}, ${o.geschat ? 'ongeveer ' : ''}${uurTekst(o.start)}`;
    if (eind - o.start > 300_000) wanneer += ' tot ' + uurTekst(eind);
    let maanTekst = `${Math.round(m.licht * 100)}% verlicht`;
    if (hoogte(m, midden, plek) < 0) maanTekst += ', onder de horizon';
    else if (object) maanTekst += `, op ${Math.round(afstand(m, positie(object, midden)))}° afstand`;
    rijen.push(['Maan', maanTekst]);
    if (object) rijen.push(['Hoogte object', `${Math.round(hoogte(object, midden, plek))}° halverwege`]);
  }
  const reeks = o.aantal && o.exp ? ` (${o.aantal} × ${getalTekst(o.exp)} s)` : '';
  const alle = [
    ['Vastgelegd', wanneer],
    ['Totale belichting', duurTekst(o.totaal) + reeks],
    ['Filter', o.filter],
    ['Locatie', o.plek],
    ['Bortle-klasse', o.bortle],
    ...rijen,
    ['Sensortemperatuur', o.temp != null && getalTekst(o.temp) + ' °C'],
    ['Bewerking', o.bewerking],
    ['Waardering', o.ster && o.ster + ' van 5'],
  ].filter(([, waarde]) => waarde);
  return [
    el('dl', {}, ...alle.map(([naam, waarde]) => paginaRij(naam, waarde))),
    ...(o.notitie
      ? [el('p', { style: 'margin-top:16px;white-space:pre-wrap;max-width:68ch' }, o.notitie)]
      : []),
  ];
}

// ---------- plannen

function toonDoel() {
  const id = objectId;
  const stand = doelStand(id);
  vervang(
    $('#o-doel'),
    el(
      'div',
      { class: 'rij', style: 'justify-content:space-between' },
      el(
        'div',
        {},
        el('h3', {}, 'Belichtingsdoel'),
        el(
          'p',
          { class: 'zacht' },
          stand
            ? doelTekst(stand)
            : 'Stel in hoeveel uur je wilt verzamelen. Het nachtplan houdt er dan rekening mee.',
        ),
      ),
      el('button', { onclick: () => kiesDoel(id) }, stand ? 'Aanpassen' : 'Doel instellen'),
    ),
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
  const object = hemelobject(objectId);
  const vast = OBJECT[objectId];
  if (!object) {
    $('#o-plan').textContent = '';
    return $('#o-inst').replaceChildren();
  }
  const { periode, nacht } = nachtVan(avond());
  const komtOp = 90 - Math.abs(staat.plek.lat - object.dec) >= 5;
  const zinnen = [];
  if (komtOp) {
    const dag = formatDatum(avond(), { day: 'numeric', month: 'long' });
    const top = hoogsteStand(object, periode, staat.plek);
    const maand = besteMaand(object);
    zinnen.push(
      top.hoogte > 10
        ? `Staat in de nacht van ${dag} het hoogst om ${uurTekst(top.t)}: ${Math.round(top.hoogte)}°.`
        : `Staat in de nacht van ${dag} te laag of het is niet donker genoeg.`,
    );
    if (maand) zinnen.push(`De beste maand is ${maand}.`);
    if (vast) zinnen.push(nachtTekst(goedeNacht(vast)) + '.');
  } else zinnen.push(`Komt vanaf ${staat.plek.naam} nauwelijks boven de horizon.`);
  $('#o-plan').textContent = zinnen.join(' ');

  if (!vast || !komtOp) return $('#o-inst').replaceChildren();
  const A = adviesVoor(vast, nacht);
  const cijfer = el('span', { class: 'cijfer' }, el('b', {}, cijferTekst(A.cijfer)), ' ' + oordeel(A.cijfer));
  $('#o-inst').replaceChildren(
    el('h3', {}, 'Instellingen voor je Seestar'),
    ...(A.blok ? [el('p', {}, 'Cijfer voor deze nacht: ', cijfer)] : []),
    ...instellingenBlok(vast, A),
  );
}

// ---------- acties

let opnameVoorFoto = null;

function toonKnoppen(opname) {
  const id = objectId;
  vervang(
    $('#o-knoppen'),
    opname &&
      el(
        'button',
        {
          class: 'hoofd',
          onclick() {
            opnameVoorFoto = opname.id;
            $('#o-file').click();
          },
        },
        opname.bewerkt ? 'Nieuwe bewerking toevoegen' : 'Bewerkte foto toevoegen',
      ),
    opname && el('button', { onclick: () => openFormulier(opname) }, 'Gegevens aanpassen'),
    el(
      'button',
      { class: opname ? '' : 'hoofd', onclick: () => openFormulier(null, id) },
      'Opname toevoegen',
    ),
    OBJECT[id] && lijstKnop(id),
    hemelobject(id) &&
      staat.scherm === 'hemelkaart' &&
      el(
        'button',
        {
          onclick() {
            venster.close();
            toonOpKaart(id);
          },
        },
        'Toon op kaart',
      ),
    opname && el('button', { class: 'kaal', onclick: () => verwijderOpname(opname) }, 'Verwijderen'),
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
