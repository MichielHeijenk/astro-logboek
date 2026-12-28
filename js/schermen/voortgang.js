// Scherm "Voortgang": totalen, belichtingsdoelen, de Messier-lijst en grafieken.

import { $, el, vervang } from '../basis/dom.js';
import { afbreekbaar, duurTekst, formatDatum, getalTekst, nachtSleutel } from '../basis/tekst.js';
import { openObject } from '../basis/acties.js';
import { CATALOGUS, OBJECT, SOORTEN } from '../hemel/catalogus.js';
import { isHaalbaar } from '../hemel/sterrenkunde.js';
import { losseOpnames } from '../model/opname.js';
import {
  belichtingVan,
  bijVerandering,
  doelStand,
  korteNaam,
  mooisteOpname,
  objectNaam,
  staat,
  vastgelegdeObjecten,
} from '../model/staat.js';
import { doelBalk, doelTekst, fotoBeeld } from './onderdelen.js';

const MESSIER = CATALOGUS.filter(o => o.m);
const belichting = opnames => losseOpnames(opnames).reduce((som, o) => som + (o.totaal || 0), 0);
const aantal = (n, een, meer) => [n, n === 1 ? een : meer];
const metNummer = (id, tekst) => (OBJECT[id]?.naam ? `${id}, ` : '') + tekst;
const miniatuur = id => {
  const foto = mooisteOpname(id)?.thumb;
  return foto && fotoBeeld(foto, '', { vervanging: '' });
};

function toonCijfers(gedaan) {
  const los = losseOpnames(staat.opnames);
  const nachten = new Set(los.filter(o => o.start).map(o => nachtSleutel(o.start)));
  const cijfers = [
    aantal(gedaan.size, 'object', 'objecten'),
    [getalTekst(belichting(los) / 3600), 'uur belicht'],
    aantal(nachten.size, 'nacht', 'nachten'),
    aantal(los.length, 'opname', 'opnames'),
  ];
  $('#cijfers').replaceChildren(...cijfers.map(([n, wat]) => el('div', {}, el('b', {}, String(n)), wat)));
}

function toonDoelen() {
  const doelen = [...staat.doelen.keys()]
    .map(id => ({ id, stand: doelStand(id) }))
    .sort((a, b) => a.stand.klaar - b.stand.klaar || b.stand.deel - a.stand.deel);
  $('#v-doelen').hidden = !doelen.length;
  const rijen = doelen.map(({ id, stand }) =>
    el(
      'button',
      { onclick: () => openObject(id) },
      el(
        'span',
        { class: 'wie' },
        el('b', {}, korteNaam(id)),
        el('small', {}, metNummer(id, doelTekst(stand))),
      ),
      el('b', { class: 'uur' }, stand.klaar ? 'Gehaald' : Math.floor(stand.deel * 100) + '%'),
      doelBalk(stand),
    ),
  );
  vervang($('#doellijst'), ...rijen);
}

function toonVastgelegd(gedaan) {
  const tegels = [...gedaan]
    .map(id => ({ id, seconden: belichtingVan(id) }))
    .sort((a, b) => b.seconden - a.seconden)
    .map(({ id, seconden }) =>
      el(
        'button',
        { 'aria-label': `${objectNaam(id)}, ${duurTekst(seconden)}`, onclick: () => openObject(id) },
        miniatuur(id),
        el(
          'span',
          {},
          el('b', {}, afbreekbaar(korteNaam(id))),
          el('small', {}, metNummer(id, duurTekst(seconden))),
        ),
      ),
    );
  $('#v-andere').hidden = !tegels.length;
  vervang($('#andere'), ...tegels);
}

const MEERVOUD = { g: 'Sterrenstelsels', b: 'Bolhopen', o: 'Open hopen', n: 'Nevels' };

/** Objecten per soort: met naam als die er is, anders alleen het nummer. */
const messierGroepen = objecten =>
  [...Object.entries(MEERVOUD), ['', 'Overig']]
    .map(([soort, titel]) => {
      const nevel = o => ('nps'.includes(o.t) ? 'n' : MEERVOUD[o.t] ? o.t : '');
      return { titel, lijst: objecten.filter(o => nevel(o) === soort) };
    })
    .filter(({ lijst }) => lijst.length)
    .map(({ titel, lijst }) =>
      el(
        'div',
        { class: 'groep' },
        el('h3', {}, titel),
        el(
          'div',
          { class: 'nummers' },
          ...lijst.map(o =>
            el(
              'button',
              { title: SOORTEN[o.t], onclick: () => openObject(o.id) },
              el('b', {}, o.id),
              o.naam && ' ' + o.naam,
            ),
          ),
        ),
      ),
    );

function toonMessier(gedaan) {
  const klaar = MESSIER.filter(o => gedaan.has(o.id));
  const open = MESSIER.filter(o => !gedaan.has(o.id));
  const kan = open.filter(o => isHaalbaar(o, staat.plek));
  const laag = open.filter(o => !kan.includes(o));
  $('#m-titel').textContent = `${klaar.length} van ${MESSIER.length}`;
  const balk = $('#m-balk');
  balk.setAttribute(
    'aria-label',
    `${klaar.length} vastgelegd, ${kan.length} haalbaar, ${laag.length} te laag`,
  );
  balk.replaceChildren(
    ...[klaar, kan, laag].map((lijst, i) => {
      const deel = el('i', { class: ['klaar', 'kan', 'laag'][i] });
      deel.style.flexGrow = lijst.length;
      return deel;
    }),
  );
  vervang($('#messier'), ...messierGroepen(kan));
  $('#m-laag').hidden = !laag.length;
  $('#m-laag summary').textContent = `${laag.length} komen niet hoog genoeg`;
  vervang($('#m-laag div'), ...messierGroepen(laag));
}

// ---------- grafieken

function toonStaven(vak, rijen) {
  const hoogste = Math.max(...rijen.map(r => r.waarde)) || 1;
  vak.replaceChildren(
    ...rijen.map(({ naam, waarde, tekst }) => {
      const staaf = el('i');
      staaf.style.setProperty('--w', (waarde / hoogste) * 100 + '%');
      return el('div', { class: 'staaf' }, el('span', {}, naam), staaf, el('span', {}, tekst));
    }),
  );
}

function toonGrafieken(gedaan) {
  const nu = new Date();
  const maanden = Array.from({ length: 12 }, (_, i) => {
    const begin = new Date(nu.getFullYear(), nu.getMonth() - 11 + i, 1);
    const eind = new Date(begin.getFullYear(), begin.getMonth() + 1, 1);
    return {
      begin,
      uren: belichting(staat.opnames.filter(o => o.start >= +begin && o.start < +eind)) / 3600,
    };
  });
  const meeste = Math.max(...maanden.map(m => m.uren)) || 1;
  $('#g-maand').replaceChildren(
    ...maanden.map(({ begin, uren }) => {
      const kolom = el('i');
      kolom.style.height = (uren / meeste) * 100 + '%';
      const naam = formatDatum(begin, { month: 'long', year: 'numeric' });
      return el(
        'div',
        { role: 'img', 'aria-label': `${naam}: ${getalTekst(uren)} uur` },
        el('small', {}, uren ? getalTekst(uren) : ''),
        kolom,
        formatDatum(begin, { month: 'narrow' }),
      );
    }),
  );
  const soorten = Object.entries(SOORTEN).map(([soort, naam]) => {
    const waarde = [...gedaan].filter(id => (OBJECT[id]?.t || 'x') === soort).length;
    return { naam: soort === 'b' ? 'Bolhoop' : naam, waarde, tekst: String(waarde) };
  });
  toonStaven(
    $('#g-soort'),
    soorten.filter(s => s.waarde),
  );
}

bijVerandering(() => {
  if (staat.scherm !== 'voortgang') return;
  const gedaan = vastgelegdeObjecten();
  toonCijfers(gedaan);
  toonDoelen();
  toonVastgelegd(gedaan);
  toonMessier(gedaan);
  toonGrafieken(gedaan);
});
