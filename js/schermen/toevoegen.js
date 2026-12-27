// Venster "Opnames toevoegen": FITS-bestanden en bewerkte foto's inlezen, controleren en bewaren.

import { $, bewaakVenster, el, meldFout, toast, vervang } from '../basis/dom.js';
import { datumTekst, duurTekst, formatDatum, getalTekst, nachtSleutel, uurTekst } from '../basis/tekst.js';
import { openFormulier } from '../basis/acties.js';
import { fitsBeeld, leesHeader } from '../beeld/fits.js';
import { isFits, isFoto, leesFoto, maakFotopaar, spiegel } from '../beeld/foto.js';
import { herkenObject, objectUitBestandsnaam } from '../hemel/objecten.js';
import { koppelBewerking, meldBewerkingen, metBewerking } from '../model/bewerking.js';
import { isDubbel, nieuwId } from '../model/opname.js';
import { korteNaam, staat } from '../model/staat.js';
import { uitHeader } from '../model/uitheader.js';
import { bewaar, bewaarFoto, wisFotosLater } from '../opslag/opslag.js';

/**
 * Een concept is een opname die nog niet is bewaard:
 *   gegevens   velden voor het record
 *   beeld      { groot, klein } uit de FITS, of null
 *   bewerkt    { groot, klein } van de bewerkte foto, of null
 *   losseFoto  alleen een foto, zonder FITS; hoort eventueel bij een bestaande opname (bij)
 *   hoe        wat er met een vorige bewerking gebeurt: 'beide' of 'vervang'
 */
let concepten = [];
let conceptVoorFoto = null;
let volgnummer = 0;

const venster = $('#d-voeg');
const zonderExtensie = naam => naam.replace(/\.[^.]+$/, '').toLowerCase();

function maakConcept(gegevens, extra) {
  return {
    nr: ++volgnummer,
    gegevens,
    beeld: null,
    bewerkt: null,
    bij: '',
    hoe: 'beide',
    aan: true,
    ...extra,
  };
}
function toonVoorbeeld(concept) {
  if (concept.voorbeeld) URL.revokeObjectURL(concept.voorbeeld);
  const klein = (concept.bewerkt || concept.beeld)?.klein;
  concept.voorbeeld = klein ? URL.createObjectURL(klein) : null;
}
function zetConcepten(nieuw) {
  for (const c of concepten) if (c.voorbeeld && !nieuw.includes(c)) URL.revokeObjectURL(c.voorbeeld);
  concepten = nieuw;
  toonConcepten();
}

function meldStand(tekst, isFout = false) {
  const stand = $('#v-stand');
  stand.hidden = !tekst;
  stand.textContent = tekst;
  stand.className = isFout ? 'let' : '';
}

// ---------- bestanden lezen

/** Leest FITS-headers. Losse opnames van hetzelfde object, dezelfde nacht en hetzelfde filter worden er één. */
async function leesFitsen(bestanden, fouten) {
  const uit = [];
  const groepen = new Map();
  for (const [i, bestand] of bestanden.entries()) {
    meldStand(`Bestand ${i + 1} van ${bestanden.length} lezen`);
    try {
      const header = await leesHeader(bestand);
      const { los, geraden, ...gegevens } = uitHeader(header, bestand.name);
      const concept = maakConcept({ ...gegevens, bestand: bestand.name }, { fits: bestand, header, geraden });
      if (los) {
        const sleutel = [
          gegevens.obj,
          gegevens.start && nachtSleutel(gegevens.start),
          gegevens.filter,
          gegevens.exp,
        ].join('|');
        const groep = groepen.get(sleutel)?.gegevens;
        if (groep) {
          groep.aantal++;
          groep.totaal = (groep.totaal || 0) + (gegevens.exp || 0);
          if (gegevens.start && gegevens.start < groep.start) groep.start = gegevens.start;
          continue;
        }
        groepen.set(sleutel, concept);
      }
      uit.push(concept);
    } catch (e) {
      fouten.push(`${bestand.name}: ${e.message}`);
    }
  }
  return uit;
}

/** Zet een bewerkte foto bij een nieuw concept van hetzelfde object, of stelt een bestaande opname voor. */
async function plaatsBewerkteFoto(bestand, nieuw) {
  const obj = objectUitBestandsnaam(bestand.name);
  const fotopaar = await maakFotopaar(await leesFoto(bestand));
  const passend = [...nieuw, ...concepten].find(
    c => obj && c.gegevens.obj === obj && !c.bewerkt && !c.losseFoto,
  );
  if (passend) {
    passend.bewerkt = fotopaar;
    toonVoorbeeld(passend);
    return;
  }
  const kandidaat = staat.opnames
    .filter(o => o.obj === obj)
    .sort((a, b) => !!a.bewerkt - !!b.bewerkt || (b.start || 0) - (a.start || 0))[0];
  nieuw.push(
    maakConcept(
      { obj, bestand: bestand.name },
      { losseFoto: true, bewerkt: fotopaar, bij: kandidaat?.id || '' },
    ),
  );
}

async function leesBestanden(bestanden) {
  const fitsen = bestanden.filter(isFits);
  const fotos = bestanden.filter(isFoto);
  if (!fitsen.length && !fotos.length) {
    return meldStand('Hier zit geen foto (JPG, PNG, TIFF) of FITS-bestand bij.');
  }
  const knoppen = [$('#b-files'), $('#b-map'), $('#b-bewaar')];
  for (const knop of knoppen) knop.disabled = true;
  const fouten = [];
  try {
    const nieuw = await leesFitsen(fitsen, fouten);
    // een foto met dezelfde naam als een FITS is het voorbeeld dat de Seestar er zelf bij maakt
    const namen = new Set(fitsen.map(f => zonderExtensie(f.name)));
    const voorbeelden = new Map();
    for (const [i, foto] of fotos.entries()) {
      const naam = zonderExtensie(foto.name);
      if (namen.has(naam) && !voorbeelden.has(naam)) {
        voorbeelden.set(naam, foto);
        continue;
      }
      meldStand(`Foto ${i + 1} van ${fotos.length} verwerken`);
      try {
        await plaatsBewerkteFoto(foto, nieuw);
      } catch (e) {
        fouten.push(`${foto.name}: ${e.message}`);
      }
    }
    for (const [i, c] of nieuw.entries()) {
      meldStand(`Voorbeeld ${i + 1} van ${nieuw.length} maken`);
      await new Promise(verder => setTimeout(verder)); // laat het scherm bijwerken
      if (c.fits) {
        const voorbeeld = voorbeelden.get(zonderExtensie(c.fits.name));
        try {
          const canvas = voorbeeld ? await leesFoto(voorbeeld) : await fitsBeeld(c.fits, c.header);
          if (canvas) c.beeld = await maakFotopaar(canvas);
          c.uitFits = !!canvas && !voorbeeld;
        } catch (e) {
          fouten.push(`${c.gegevens.bestand}: geen voorbeeld (${e.message})`);
        }
        c.dubbel = isDubbel(c.gegevens, [...staat.opnames, ...concepten.map(x => x.gegevens)]);
        c.aan = !c.dubbel;
      }
      toonVoorbeeld(c);
      concepten.push(c);
    }
  } finally {
    for (const knop of knoppen) knop.disabled = false;
    toonConcepten();
  }
  const meer = fouten.length > 4 ? ` en nog ${fouten.length - 4}` : '';
  meldStand(fouten.length ? `Niet gelukt: ${fouten.slice(0, 4).join('; ')}${meer}` : '', true);
}

// ---------- concepten tonen

function toonTelling() {
  const n = concepten.filter(c => c.aan).length;
  $('#v-voet').hidden = !concepten.length;
  $('#b-bewaar').disabled = !n;
  $('#b-bewaar').textContent = n === 1 ? '1 opname bewaren' : n + ' opnames bewaren';
}

function keuzelijst(id, label, waarde, opties, bijKeuze) {
  const lijst = el(
    'select',
    { id, 'aria-label': label, style: 'margin-bottom:8px', onchange: () => bijKeuze(lijst.value) },
    ...opties.map(([value, tekst]) => el('option', { value }, tekst)),
  );
  lijst.value = waarde;
  return lijst;
}

function objectVeld(c) {
  const invoer = el('input', {
    id: 'c-obj-' + c.nr,
    list: 'objecten',
    'aria-label': 'Object',
    value: c.gegevens.obj,
    placeholder: 'Welk object is dit?',
    onchange() {
      c.gegevens.obj = invoer.value = herkenObject(invoer.value);
      c.geraden = false;
    },
  });
  return invoer;
}

function koppelKeuzes(c) {
  const dag = o => (o.start ? formatDatum(o.start, { day: 'numeric', month: 'short' }) : 'Zonder datum');
  const opnames = [...staat.opnames].sort((a, b) => (b.start || 0) - (a.start || 0));
  const heeftBewerking = staat.opnames.find(o => o.id === c.bij)?.bewerkt;
  return [
    el('p', { class: 'klein zacht' }, 'Hoort bij'),
    keuzelijst(
      'c-bij-' + c.nr,
      'Hoort bij',
      c.bij,
      [['', 'Nieuwe opname'], ...opnames.map(o => [o.id, `${dag(o)}: ${korteNaam(o.obj)}`])],
      waarde => {
        c.bij = waarde;
        toonConcepten();
      },
    ),
    ...(heeftBewerking
      ? [
          el(
            'p',
            { class: 'klein let', style: 'margin-bottom:4px' },
            'Deze opname heeft al een bewerkte foto.',
          ),
          keuzelijst(
            'c-hoe-' + c.nr,
            'Vorige bewerking',
            c.hoe,
            [
              ['beide', 'Vorige bewerking ook bewaren'],
              ['vervang', 'Vorige bewerking vervangen'],
            ],
            waarde => (c.hoe = waarde),
          ),
        ]
      : []),
  ];
}

function gegevensRegel({ start, totaal, aantal, exp, filter }) {
  return [
    start ? `${datumTekst(start)} ${uurTekst(start)}` : 'datum onbekend',
    totaal && `${duurTekst(totaal)} (${aantal} × ${getalTekst(exp || 0)} s)`,
    filter && 'filter ' + filter,
  ]
    .filter(Boolean)
    .join(', ');
}

function conceptKaart(c) {
  const vink = el('input', { type: 'checkbox', id: 'c-aan-' + c.nr });
  vink.checked = c.aan;
  vink.onchange = () => {
    c.aan = vink.checked;
    toonTelling();
  };
  const kiesFoto = () => {
    conceptVoorFoto = c;
    $('#c-file').click();
  };
  return el(
    'div',
    { class: 'concept' },
    el(
      'div',
      { class: 'beeld' },
      c.voorbeeld
        ? el('img', { src: c.voorbeeld, alt: 'Voorbeeld van ' + c.gegevens.bestand })
        : el('small', { class: 'zacht' }, 'Geen voorbeeld'),
    ),
    el(
      'div',
      {},
      ...(c.losseFoto && staat.opnames.length ? koppelKeuzes(c) : []),
      !c.bij && objectVeld(c),
      !c.losseFoto && el('p', { class: 'klein', style: 'margin-top:6px' }, gegevensRegel(c.gegevens)),
      c.geraden &&
        el('p', { class: 'klein let' }, 'Object afgeleid uit de coördinaten, controleer het even.'),
      c.dubbel && el('p', { class: 'klein let' }, 'Deze staat al in je logboek.'),
      el('p', { class: 'klein zacht', style: 'overflow-wrap:anywhere' }, c.gegevens.bestand),
      el(
        'div',
        { class: 'rij' },
        el('label', { class: 'rij' }, vink, 'Bewaren'),
        !c.losseFoto &&
          el('button', { onclick: kiesFoto }, c.bewerkt ? 'Andere bewerkte foto' : 'Bewerkte foto erbij'),
        c.uitFits && !c.bewerkt && el('button', { onclick: () => spiegelConcept(c) }, 'Spiegel beeld'),
      ),
    ),
  );
}

function toonConcepten() {
  vervang($('#concepten'), ...concepten.map(conceptKaart));
  toonTelling();
}

async function spiegelConcept(c) {
  try {
    c.beeld = await spiegel(c.beeld.groot);
    toonVoorbeeld(c);
    toonConcepten();
  } catch (e) {
    meldFout(e);
  }
}

$('#c-file').onchange = async e => {
  const bestand = e.target.files[0];
  const c = conceptVoorFoto;
  e.target.value = '';
  if (!bestand || !c) return;
  try {
    c.bewerkt = await maakFotopaar(await leesFoto(bestand));
    c.aan = true;
    toonVoorbeeld(c);
    toonConcepten();
  } catch (fout) {
    meldFout(fout);
  }
};

// ---------- bewaren

async function bewaarNieuw(c) {
  let record = {
    ...c.gegevens,
    id: nieuwId(),
    plek: $('#v-plek').value.trim(),
    telescoop: 's50',
    gemaakt: Date.now(),
    foto: c.beeld ? await bewaarFoto(c.beeld.groot) : null,
    thumb: c.beeld ? await bewaarFoto(c.beeld.klein) : null,
  };
  if (c.bewerkt) ({ nieuw: record } = await metBewerking(record, c.bewerkt));
  await bewaar('opnames/' + record.id, record);
}

async function bewaarConcepten() {
  const gekozen = concepten.filter(c => c.aan);
  if (gekozen.some(c => !c.gegevens.obj && !c.bij)) {
    meldStand('Vul eerst bij elke opname een object in.', true);
    return $('#v-stand').scrollIntoView();
  }
  const knop = $('#b-bewaar');
  knop.disabled = true;
  const klaar = new Set();
  const koppelingen = [];
  // de laatste stand per opname, zodat twee foto's voor dezelfde opname elkaar niet overschrijven
  const stand = new Map(staat.opnames.map(o => [o.id, o]));
  try {
    for (const c of gekozen) {
      knop.textContent = `${klaar.size + 1} van ${gekozen.length} bewaren`;
      const bestaand = stand.get(c.bij);
      if (bestaand) {
        const koppeling = await koppelBewerking(bestaand, c.bewerkt, c.hoe);
        stand.set(bestaand.id, koppeling.nieuw);
        koppelingen.push(koppeling);
      } else await bewaarNieuw(c);
      klaar.add(c);
    }
    zetConcepten([]);
    venster.close();
    const een = koppelingen.length ? 'Bewerkte foto bewaard' : 'Opname bewaard';
    const tekst = gekozen.length === 1 ? een : `${gekozen.length} opnames bewaard`;
    if (koppelingen.length === gekozen.length) return meldBewerkingen(tekst, koppelingen);
    toast(tekst);
  } catch (e) {
    zetConcepten(concepten.filter(c => !klaar.has(c)));
    meldFout(e);
  }
  // hier kan niets meer ongedaan worden gemaakt, dus vervangen foto's mogen meteen weg
  await wisFotosLater(koppelingen.flatMap(k => k.weg)).nu();
}
$('#b-bewaar').onclick = () => bewaarConcepten().catch(meldFout).finally(toonTelling);

// ---------- openen en bestanden kiezen

function openToevoegen() {
  zetConcepten([]);
  meldStand('');
  $('#v-plek').value = staat.plek.naam;
  venster.showModal();
}
for (const knop of [$('#b-toevoegen'), ...document.querySelectorAll('[data-toevoegen]')]) {
  knop.onclick = openToevoegen;
}
$('#b-files').onclick = () => $('#in-files').click();
$('#b-map').onclick = () => $('#in-map').click();
$('#b-map').hidden =
  !('webkitdirectory' in HTMLInputElement.prototype) || matchMedia('(pointer: coarse)').matches;
$('#b-hand').onclick = () => {
  venster.close();
  openFormulier(null);
};
for (const invoer of [$('#in-files'), $('#in-map')]) {
  invoer.onchange = () => {
    const bestanden = [...invoer.files];
    invoer.value = '';
    leesBestanden(bestanden).catch(meldFout);
  };
}
const drop = $('#drop');
drop.ondragover = e => {
  e.preventDefault();
  drop.classList.add('op');
};
drop.ondragleave = () => drop.classList.remove('op');
drop.ondrop = e => {
  e.preventDefault();
  drop.classList.remove('op');
  leesBestanden([...e.dataTransfer.files]).catch(meldFout);
};

bewaakVenster('#d-voeg', {
  waarschuwing: () => concepten.some(c => c.aan) && 'Je gekozen opnames zijn nog niet bewaard.',
  opruimen: () => zetConcepten([]),
});
