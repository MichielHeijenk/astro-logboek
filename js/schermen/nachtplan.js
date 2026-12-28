// Scherm "Nachtplan": avondplanning, doelen met cijfer en instellingen, en de eigen lijst.

import { $, el, svg, vervang } from '../basis/dom.js';
import { duurTekst, getalTekst } from '../basis/tekst.js';
import { openObject } from '../basis/acties.js';
import { CATALOGUS, OBJECT, SOORT_KORT, SOORTEN } from '../hemel/catalogus.js';
import { bijVerandering, doelStand, isBezig, staat, vastgelegdeObjecten } from '../model/staat.js';
import { maakPlanning } from '../plan/advies.js';
import {
  adviesVoor,
  avond,
  avondSleutel,
  goedeNacht,
  nachtVan,
  planningGewicht,
  voorrang,
} from '../plan/nachten.js';
import { TELESCOOP } from '../plan/telescoop.js';
import { toonNachtband } from './nachtband.js';
import { cijferRing, instellingenBlok, lijstKnop, nachtTekst, tijdvakTekst } from './onderdelen.js';

const PER_KEER = 12;
let aantal = PER_KEER;
let ondanksWeer = false;
let eigenLijst = false;
let getoond = ''; // avond waar bovenstaande keuzes bij horen
const uitgeklapt = new Set();

/** Het beeld van de telescoop met het object erin, op dezelfde schaal. */
function schets({ lengte, breedte }) {
  const { beeld } = TELESCOOP;
  const schaal = 88 / beeld.hoogte;
  const w = beeld.breedte * schaal;
  const h = beeld.hoogte * schaal;
  const s = svg('svg', {
    viewBox: '0 0 104 130',
    role: 'img',
    'aria-label':
      `Object van ongeveer ${getalTekst(lengte)} bij ${getalTekst(breedte)} boogminuten ` +
      `in een beeld van ${beeld.breedte} bij ${beeld.hoogte}`,
  });
  const straal = boogminuten => Math.max(1.5, (boogminuten * schaal) / 2);
  s.append(
    svg('rect', { width: 104, height: 130, rx: 8, class: 'schets-vlak' }),
    svg('ellipse', {
      cx: 52,
      cy: 65,
      rx: straal(breedte),
      ry: straal(lengte),
      class: 'schets-object',
    }),
    svg('rect', {
      x: 52 - w / 2,
      y: 65 - h / 2,
      width: w,
      height: h,
      class: 'schets-beeld',
    }),
  );
  return s;
}

const scoreBalken = delen =>
  el(
    'div',
    { class: 'delen' },
    ...delen.map(([naam, score]) => {
      const balk = el('i');
      const procent = Math.round(score * 100);
      balk.style.setProperty('--w', procent + '%');
      return el('div', { role: 'img', 'aria-label': `${naam}: ${procent} van 100` }, naam, balk);
    }),
  );

const samen = (...delen) => delen.filter(Boolean).join(', ');
const melding = tekst => el('p', { class: 'zacht' }, tekst);

// ---------- avondplanning

function toonPlanning(planning) {
  $('#p-planning').hidden = !planning.length;
  if (!planning.length) return;
  const regels = planning.map(({ o, A, van, tot }, i) =>
    el(
      'li',
      {},
      el(
        'button',
        { onclick: () => openObject(o.id) },
        el('span', { class: 'nr' }, String(i + 1)),
        el(
          'span',
          { class: 'wie' },
          el('b', {}, o.naam || o.id),
          el('small', {}, samen(A.metFilter ? 'LP-filter' : 'geen filter', A.seconden + ' s')),
        ),
        el('span', { class: 'uur' }, tijdvakTekst({ van, tot })),
      ),
    ),
  );
  vervang($('#pl-lijst'), ...regels);
}

// ---------- alle doelen

const doelUitleg = (o, A) =>
  el(
    'div',
    { class: 'meer' },
    el('div', { class: 'meer-beeld' }, schets(A.maat), scoreBalken(A.delen)),
    ...instellingenBlok(o, A),
    el(
      'div',
      { class: 'rij' },
      lijstKnop(o.id),
      el('button', { class: 'kaal', onclick: () => openObject(o.id) }, 'Objectpagina'),
    ),
  );

function doelRij({ o, A }) {
  const stand = doelStand(o.id);
  const rij = el(
    'details',
    { class: 'doel', open: uitgeklapt.has(o.id) },
    el(
      'summary',
      {},
      cijferRing(A.cijfer),
      el(
        'span',
        { class: 'wie' },
        el('b', {}, o.naam || o.id),
        el(
          'small',
          {},
          samen(
            o.naam && o.id,
            isBezig(o.id) ? `doel: nog ${duurTekst(stand.rest)}` : SOORT_KORT[o.t],
            staat.wensen.has(o.id) && 'op je lijst',
          ),
        ),
      ),
      el('span', { class: 'uur' }, tijdvakTekst(A.blok)),
    ),
  );
  if (rij.open) rij.append(doelUitleg(o, A));
  rij.ontoggle = () => {
    if (!rij.open) return uitgeklapt.delete(o.id);
    uitgeklapt.add(o.id);
    if (rij.children.length === 1) rij.append(doelUitleg(o, A));
  };
  return rij;
}

function toonDoelen(doelen, { periode, nacht }) {
  let leeg = 'Geen doelen gevonden met deze keuze.';
  if (!periode) leeg = 'Niet donker genoeg. Kies een andere avond.';
  else if (!nacht.vakken.length) leeg = 'Deze nacht is (bijna) voorbij. Kies een andere avond.';
  vervang($('#p-lijst'), ...(doelen.length ? doelen.slice(0, aantal).map(doelRij) : [melding(leeg)]));
  $('#p-meer').hidden = doelen.length <= aantal;
}

// ---------- eigen lijst

function toonEigenLijst(doelen, teSlecht) {
  const vannacht = new Map(teSlecht ? [] : doelen.map(({ o, A }) => [o.id, A]));
  const rijen = [...staat.wensen]
    .filter(id => OBJECT[id])
    .map(id => ({ o: OBJECT[id], A: vannacht.get(id), volgende: goedeNacht(OBJECT[id]) }))
    .sort(
      (a, b) =>
        (b.A?.cijfer || 0) - (a.A?.cijfer || 0) ||
        (a.volgende?.dag ?? Infinity) - (b.volgende?.dag ?? Infinity) ||
        0,
    )
    .map(({ o, A, volgende }) =>
      el(
        'button',
        { onclick: () => openObject(o.id) },
        cijferRing(A?.cijfer),
        el(
          'span',
          { class: 'wie' },
          el('b', {}, o.naam || o.id),
          el('small', {}, samen(o.naam && o.id, SOORT_KORT[o.t])),
          el('small', {}, nachtTekst(volgende)),
        ),
        el('span', { class: 'uur' }, A ? tijdvakTekst(A.blok) : teSlecht ? 'slecht weer' : 'niet nu'),
      ),
    );
  const leeg = melding('Nog leeg. Open een object en zet het op je lijst.');
  vervang($('#mijn-rijen'), ...(rijen.length ? rijen : [leeg]));
}

// ---------- het scherm

function toonNachtplan() {
  if (staat.scherm !== 'nachtplan') return;
  if (getoond !== avondSleutel()) {
    getoond = avondSleutel();
    aantal = PER_KEER;
    ondanksWeer = false;
  }
  const n = nachtVan(avond());
  const teSlecht = n.weer?.kan === 0;
  const gedaan = vastgelegdeObjecten();
  const soort = $('#p-soort').value;
  const ookGedaan = $('#p-ook').checked;
  const doelen = CATALOGUS.filter(
    o =>
      o.t !== 'x' &&
      ((eigenLijst && staat.wensen.has(o.id)) ||
        ((!soort || o.t === soort) && (ookGedaan || !gedaan.has(o.id) || isBezig(o.id)))),
  )
    .map(o => ({ o, A: adviesVoor(o, n.nacht) }))
    .filter(({ A }) => A.blok)
    .sort((a, b) => b.A.cijfer + voorrang(b.o.id) - a.A.cijfer - voorrang(a.o.id));

  $('#p-alle').setAttribute('aria-pressed', String(!eigenLijst));
  $('#p-mijn').setAttribute('aria-pressed', String(eigenLijst));
  $('#p-mijn').textContent = `Mijn lijst ${staat.wensen.size || ''}`.trim();
  $('#p-toch').hidden = !teSlecht || ondanksWeer || eigenLijst;
  $('#p-doelen').hidden = (teSlecht && !ondanksWeer) || eigenLijst;
  $('#p-lijstvak').hidden = !eigenLijst;

  const planning = teSlecht ? [] : maakPlanning(n.nacht, doelen, o => planningGewicht(o.id));
  toonNachtband(n, planning);
  toonPlanning(planning);
  if (eigenLijst) toonEigenLijst(doelen, teSlecht);
  else toonDoelen(doelen, n);
}

$('#p-soort').append(
  el('option', { value: '' }, 'Alle soorten'),
  ...Object.entries(SOORTEN)
    .filter(([soort]) => soort !== 'x')
    .map(([soort, naam]) => el('option', { value: soort }, naam)),
);
$('#p-soort').onchange = $('#p-ook').onchange = () => {
  aantal = PER_KEER;
  toonNachtplan();
};
$('#p-meer').onclick = () => {
  aantal += PER_KEER;
  toonNachtplan();
};
$('#p-toch').onclick = () => {
  ondanksWeer = true;
  toonNachtplan();
};
for (const [knop, eigen] of [
  ['#p-alle', false],
  ['#p-mijn', true],
]) {
  $(knop).onclick = () => {
    eigenLijst = eigen;
    toonNachtplan();
  };
}
bijVerandering(toonNachtplan);
