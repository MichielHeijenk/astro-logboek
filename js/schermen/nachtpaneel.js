// Feiten en weer van een nacht: gedeeld door de hemelkaart en het nachtplan.

import { $, el, vervang } from '../basis/dom.js';
import { icoon, maanIcoon } from '../basis/iconen.js';
import { datumSleutel, formatDatum, uurTekst } from '../basis/tekst.js';
import { donker, maan, maanTijden } from '../hemel/sterrenkunde.js';
import { bijVerandering, staat } from '../model/staat.js';
import {
  avond,
  avondSleutel,
  huidigeNacht,
  kiesAvond,
  laadWeer,
  regenOordeel,
  weerIsGevraagd,
  weerOordeel,
} from '../plan/nachten.js';
import { GRENS, TE_BEWOLKT } from '../plan/weer.js';
import { feit, openKalender } from './onderdelen.js';

const HALVE_DAG = 12 * 3_600_000;
const NACHTEN = 7;

export const avondNaam = (dag, lang = false) =>
  formatDatum(dag, { weekday: lang ? 'long' : 'short', day: 'numeric', month: lang ? 'long' : 'short' });

/** Donkere uren en maan van een avond. */
export function nachtFeiten(dag) {
  const periode = donker(dag, staat.plek);
  const stand = maan(periode ? (periode.van + periode.tot) / 2 : dag + HALVE_DAG);
  const { op, onder } = maanTijden(dag, staat.plek);
  const [eerst] = [
    [op, 'op om'],
    [onder, 'onder om'],
  ]
    .filter(([t]) => t)
    .sort(([a], [b]) => a - b);
  return [
    periode
      ? feit(
          'donker',
          `${uurTekst(periode.van)} – ${uurTekst(periode.tot)}`,
          periode.grijs ? 'grijze nacht' : 'donker',
        )
      : feit('donker', 'Niet donker'),
    feit(
      maanIcoon(stand),
      `Maan ${Math.round(stand.licht * 100)}%`,
      eerst && `${eerst[1]} ${uurTekst(eerst[0])}`,
    ),
  ];
}

const weerTijd = w => (w.kan ? `${uurTekst(w.van)} – ${uurTekst(w.tot)}` : '');

// ---------- regen

/** Waarschuwing voor regen tussen de avond en 9 uur 's ochtends, of null als het droog blijft. */
function regenMelding(dag) {
  const r = regenOordeel(dag);
  if (!r || r.kans == null) return null;
  const vanaf = t => (t <= Date.now() ? 'nu' : `vanaf ${uurTekst(t)}`);
  const kop = r.zeker == null ? `Kans op regen ${vanaf(r.kans)}` : `Regen verwacht ${vanaf(r.zeker)}`;
  const eerder = r.zeker != null && r.kans < r.zeker ? `Eerste kans op een bui ${vanaf(r.kans)}. ` : '';
  return el(
    'span',
    { class: 'regen' },
    icoon('regen'),
    el('span', {}, el('b', {}, kop), el('small', {}, eerder + 'Zorg dat je telescoop dan binnen staat.')),
  );
}

// ---------- groot oordeel bij de hemelkaart

const GESCHIKT = ['Niet geschikt', 'Misschien geschikt', 'Geschikt'];
const vanavond = $('#vanavond');
vanavond.onclick = () => {
  kiesAvond(null);
  location.hash = 'nachtplan';
};
function toonVanavond() {
  const dag = huidigeNacht();
  const w = weerOordeel(donker(dag, staat.plek));
  const waarom = !w
    ? weerStatus(w)
    : w.kan === 2
      ? `Helder, ${weerTijd(w)}`
      : w.kan
        ? `Beste kans ${weerTijd(w)}`
        : w.reden;
  const droog = regenOordeel(dag);
  vanavond.className = w ? 'k' + w.kan : '';
  vanavond.replaceChildren(
    el(
      'span',
      { class: 'oordeel' },
      el('small', {}, 'Vannacht'),
      el('b', {}, w ? GESCHIKT[w.kan] : 'Nog onbekend'),
      el('span', {}, waarom),
      droog?.volledig && droog.kans == null ? el('span', {}, 'Het blijft droog tot 09:00') : '',
      w && staat.weer.verouderd ? el('span', {}, weerStatus(w)) : '',
    ),
    icoon('rechts'),
    regenMelding(dag) ?? '',
  );
}

// ---------- weer in het nachtplan

function weerFeiten(w) {
  if (!w?.uren.length) return [];
  const m = w.dauwmarge;
  const dauw = m == null ? '' : m < 3 ? 'veel dauw' : m < 5 ? 'kans op dauw' : 'weinig dauw';
  return [
    feit(
      'wind',
      `${Math.round(w.windstoot)} km/u`,
      w.windstoot > GRENS.windstoot ? 'zware windstoten' : 'windstoten',
    ),
    dauw && feit('dauw', dauw[0].toUpperCase() + dauw.slice(1), m < 3 && 'verwarming aan'),
    w.nevel && feit('dauw', 'Kans op mist', 'vochtig en windstil'),
    w.modellen > 1 &&
      (w.kan || w.reden === TE_BEWOLKT) &&
      feit('modellen', `${w.eens} van ${w.modellen}`, 'modellen eens'),
  ];
}

function weerStatus(w) {
  if (staat.weerFout) return 'Het weer kon niet worden opgehaald. Controleer je verbinding.';
  if (!staat.weer) return 'Het weer wordt opgehaald.';
  if (staat.weer.verouderd) return `Geen verbinding. Verwachting van ${uurTekst(staat.weer.op)}.`;
  return w ? '' : 'De weersverwachting gaat tot een week vooruit.';
}

function toonWeer() {
  const w = weerOordeel(donker(avond(), staat.plek));
  const status = weerStatus(w);
  $('#weer-stand').textContent = status;
  $('#weer-stand').hidden = !status;
  const kop = $('#weer-kop');
  kop.className = w ? 'k' + w.kan : '';
  kop.firstElementChild.textContent = w ? w.titel : avondNaam(avond(), true);
  kop.lastElementChild.textContent = w ? weerTijd(w) : '';
  $('#weer-regen').replaceChildren(regenMelding(avond()) ?? '');
  $('#weer-feiten').replaceChildren(...[...nachtFeiten(avond()), ...weerFeiten(w)].filter(Boolean));
}

function toonNachten() {
  const begin = huidigeNacht();
  const gekozen = avondSleutel();
  const sleutels = [];
  const knoppen = Array.from({ length: NACHTEN }, (_, i) => {
    const dag = new Date(begin);
    dag.setDate(dag.getDate() + i);
    const sleutel = datumSleutel(dag);
    sleutels.push(sleutel);
    const w = weerOordeel(donker(dag, staat.plek));
    const stand = maan(+dag + HALVE_DAG);
    const naam = i ? formatDatum(dag, { weekday: 'short', day: 'numeric' }) : 'Vannacht';
    return el(
      'button',
      {
        class: w ? 'k' + w.kan : '',
        'aria-pressed': String(gekozen === sleutel),
        'aria-label': `${naam}: ${w ? w.titel.toLowerCase() : 'weer onbekend'}, maan ${Math.round(stand.licht * 100)}%`,
        onclick: () => kiesAvond(sleutel),
      },
      el('b', {}, naam),
      maanIcoon(stand),
      el('i', { class: 'streep' }),
    );
  });
  const ver = !sleutels.includes(gekozen);
  const invoer = openKalender(
    el('input', {
      type: 'date',
      id: 'p-dag',
      'aria-label': 'Andere avond',
      onchange: e => kiesAvond(e.target.value),
    }),
  );
  invoer.value = gekozen;
  vervang(
    $('#nachten'),
    ...knoppen,
    el(
      'label',
      { class: 'datum' + (ver ? ' gekozen' : '') },
      el('b', {}, ver ? avondNaam(avond()) : 'Later'),
      icoon('kalender'),
      invoer,
    ),
  );
}

bijVerandering(() => {
  // pas laden als de eigen locatie bekend is, en opnieuw als die verandert
  if (staat.plekGeladen && !weerIsGevraagd()) laadWeer();
  if (staat.scherm === 'hemelkaart') toonVanavond();
  if (staat.scherm !== 'nachtplan') return;
  $('#p-titel').textContent = 'Nacht van ' + avondNaam(avond(), true);
  toonWeer();
  toonNachten();
});
