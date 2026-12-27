// Scherm "Voortgang": totalen, belichtingsdoelen, de Messier-lijst en grafieken.

import { $, el, vervang } from '../basis/dom.js';
import { afbreekbaar, duurTekst, formatDatum, getalTekst, nachtSleutel } from '../basis/tekst.js';
import { openObject } from '../basis/acties.js';
import { CATALOGUS, OBJECT, SOORT_KORT, SOORTEN } from '../hemel/catalogus.js';
import { isHaalbaar, minimaleHoogte } from '../hemel/sterrenkunde.js';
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
const belichting = opnames => opnames.reduce((som, o) => som + (o.totaal || 0), 0);
const aantal = (n, een, meer) => [n, n === 1 ? een : meer];
const metNummer = (id, tekst) => (OBJECT[id]?.naam ? `${id}, ` : '') + tekst;
const miniatuur = id => {
  const foto = mooisteOpname(id)?.thumb;
  return foto && fotoBeeld(foto, '', { vervanging: '' });
};

function toonCijfers(gedaan) {
  const nachten = new Set(staat.opnames.filter(o => o.start).map(o => nachtSleutel(o.start)));
  const cijfers = [
    aantal(gedaan.size, 'object', 'objecten'),
    [getalTekst(belichting(staat.opnames) / 3600), 'uur belicht'],
    aantal(nachten.size, 'nacht', 'nachten'),
    aantal(staat.opnames.length, 'opname', 'opnames'),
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

function toonAndere(gedaan) {
  const andere = [...gedaan]
    .filter(id => !OBJECT[id]?.m)
    .map(id => ({ id, tijd: duurTekst(belichtingVan(id)), seconden: belichtingVan(id) }))
    .sort((a, b) => b.seconden - a.seconden);
  $('#v-andere').hidden = !andere.length;
  $('#an-titel').textContent = aantal(andere.length, 'ander object', 'andere objecten').join(' ');
  const tegels = andere.map(({ id, tijd }) =>
    el(
      'button',
      { class: 'ja', 'aria-label': `${objectNaam(id)}, ${tijd}`, onclick: () => openObject(id) },
      miniatuur(id),
      el('span', {}, el('b', {}, afbreekbaar(korteNaam(id))), el('small', {}, metNummer(id, tijd))),
    ),
  );
  vervang($('#andere'), ...tegels);
}

function toonMessier(gedaan) {
  const haalbaar = new Set(MESSIER.filter(o => isHaalbaar(o, staat.plek)).map(o => o.id));
  const klaar = MESSIER.filter(o => gedaan.has(o.id)).length;
  const grens = `${staat.plek.horizon ? 'vrij van je horizon of ' : ''}boven ${minimaleHoogte(staat.plek)} graden`;
  $('#m-titel').textContent = `${klaar} van de ${MESSIER.length} Messier-objecten`;
  $('#m-uitleg').textContent =
    `Vanaf jouw plek zijn er ${haalbaar.size} haalbaar. De gedimde komen nooit ${grens}, net als in het nachtplan.`;
  const tegels = MESSIER.map(o => {
    const heb = gedaan.has(o.id);
    const kan = haalbaar.has(o.id);
    const uitleg = heb ? 'vastgelegd' : kan ? 'nog niet vastgelegd' : 'niet haalbaar vanaf jouw plek';
    return el(
      'button',
      {
        class: [heb && 'ja', !kan && 'laag'].filter(Boolean).join(' '),
        title: objectNaam(o.id),
        'aria-label': `${objectNaam(o.id)}, ${uitleg}`,
        onclick: () => openObject(o.id),
      },
      miniatuur(o.id),
      el('span', {}, el('b', {}, o.id), el('small', {}, afbreekbaar(o.naam || SOORT_KORT[o.t]))),
    );
  });
  vervang($('#messier'), ...tegels);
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
    const waarde = belichting(staat.opnames.filter(o => o.start >= +begin && o.start < +eind));
    return {
      naam: formatDatum(begin, { month: 'long', year: '2-digit' }).replace(' ', ' ’'),
      waarde,
      tekst: waarde ? getalTekst(waarde / 3600) + ' u' : '–',
    };
  });
  toonStaven($('#g-maand'), maanden);
  const soorten = Object.entries(SOORTEN).map(([soort, naam]) => {
    const waarde = [...gedaan].filter(id => (OBJECT[id]?.t || 'x') === soort).length;
    return { naam: soort === 'b' ? 'Bolhoop' : naam, waarde, tekst: String(waarde) };
  });
  toonStaven($('#g-soort'), soorten);
}

bijVerandering(() => {
  if (staat.scherm !== 'voortgang') return;
  const gedaan = vastgelegdeObjecten();
  toonCijfers(gedaan);
  toonDoelen();
  toonAndere(gedaan);
  toonMessier(gedaan);
  toonGrafieken(gedaan);
});
