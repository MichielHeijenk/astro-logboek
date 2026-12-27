// Kop van een nacht en het weer: gedeeld door de hemelkaart en het nachtplan.

import { $, el, vervang } from '../basis/dom.js';
import { datumSleutel, formatDatum, uurTekst } from '../basis/tekst.js';
import { donker, maan, maanTijden } from '../hemel/sterrenkunde.js';
import { bijVerandering, staat } from '../model/staat.js';
import {
  avond,
  avondSleutel,
  huidigeNacht,
  kiesAvond,
  laadWeer,
  weerIsGevraagd,
  weerOordeel,
} from '../plan/nachten.js';
import { GRENS, TE_BEWOLKT } from '../plan/weer.js';

const HALVE_DAG = 12 * 3_600_000;

/** Titel en beschrijving van de gekozen nacht. */
export function nachtKop() {
  const dag = avond();
  const periode = donker(dag, staat.plek);
  const midden = periode ? (periode.van + periode.tot) / 2 : dag + HALVE_DAG;
  const { licht } = maan(midden);
  const { op, onder } = maanTijden(dag, staat.plek);

  let donkerte = 'Het wordt deze nacht niet volledig donker.';
  if (periode?.grijs) {
    donkerte =
      `Een grijze nacht: het wordt niet helemaal donker. De beste uren zijn van ${uurTekst(periode.van)} ` +
      `tot ${uurTekst(periode.tot)}. Kies heldere doelen, vooral sterrenhopen.`;
  } else if (periode) donkerte = `Echt donker van ${uurTekst(periode.van)} tot ${uurTekst(periode.tot)}.`;

  const tip = licht > 0.6 ? ', kies liever sterrenhopen of het LP-filter bij nevels' : '';
  const tijden = [
    [op, 'op'],
    [onder, 'onder'],
  ]
    .filter(([t]) => t)
    .sort(([a], [b]) => a - b)
    .map(([t, wat]) => `${wat} om ${uurTekst(t)}`);
  return {
    titel: 'Nacht van ' + formatDatum(dag, { weekday: 'long', day: 'numeric', month: 'long' }),
    tekst: [
      donkerte,
      `De maan is ${Math.round(licht * 100)}% verlicht${tip}.`,
      tijden.length && `Maan ${tijden.join(', ')}.`,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

function weerZin(w) {
  if (w.kan === 2) return `Helder genoeg van ongeveer ${uurTekst(w.van)} tot ${uurTekst(w.tot)}.`;
  if (w.kan === 1) return `Er is kans op opklaringen tussen ${uurTekst(w.van)} en ${uurTekst(w.tot)}.`;
  return `Fotograferen lukt niet: ${w.reden}.`;
}

// ---------- balkje boven de hemelkaart

const kort = $('#weerkort');
kort.onclick = () => {
  kiesAvond(null);
  location.hash = 'nachtplan';
};
function toonKort() {
  const w = weerOordeel(donker(huidigeNacht(), staat.plek));
  kort.hidden = !w;
  if (!w) return;
  kort.className = 'k' + w.kan;
  kort.replaceChildren(
    el('i', { class: 'stip' }),
    el('span', {}, el('b', {}, `Vannacht: ${w.titel.toLowerCase()}. `), weerZin(w)),
  );
}

// ---------- weer in het nachtplan

function uurBlokje(u) {
  const balk = el('i');
  balk.style.setProperty('--h', Math.round(u.wolk) + '%');
  const wolk = Math.round(u.wolk) + '%';
  const extra = u.regen ? 'regen' : u.mist ? 'mist' : '';
  return el(
    'div',
    {
      class: 's' + u.staat,
      role: 'img',
      'aria-label': `${uurTekst(u.t)}: ${wolk} bewolking${extra && ', ' + extra}`,
    },
    el('b', {}, wolk),
    balk,
    formatDatum(u.t, { hour: '2-digit' }).replace(/\D/g, ''),
    el('br'),
    extra,
  );
}

function weerFeiten(w) {
  if (!w.uren.length) return [];
  const m = w.dauwmarge;
  const dauw = m == null ? '' : m < 3 ? 'grote kans, verwarming aan' : m < 5 ? 'kans op dauw' : 'weinig kans';
  const zwaar = w.windstoot > GRENS.windstoot ? ', zware windstoten' : '';
  const overBewolking = w.kan || w.reden === TE_BEWOLKT;
  return [
    ['Gemiddelde bewolking', Math.round(w.bewolking) + '%'],
    ['Windstoten', `tot ${Math.round(w.windstoot)} km/u${zwaar}`],
    ['Dauw', dauw],
    [
      'Zekerheid',
      w.modellen > 1 &&
        overBewolking &&
        `${w.eens} van ${w.modellen} weermodellen ${w.eens === 1 ? 'verwacht' : 'verwachten'} dit`,
    ],
  ].filter(([, waarde]) => waarde);
}

function weerStatus(w) {
  if (staat.weerFout) return 'Het weer kon niet worden opgehaald. Controleer je internetverbinding.';
  if (!staat.weer) return 'Het weer wordt opgehaald.';
  if (staat.weer.verouderd) return `Geen verbinding. Dit is de verwachting van ${uurTekst(staat.weer.op)}.`;
  return w ? '' : 'Voor deze nacht is er geen verwachting. Die gaat tot een week vooruit.';
}

function toonWeer() {
  const w = weerOordeel(donker(avond(), staat.plek));
  const status = weerStatus(w);
  $('#weer-stand').textContent = status;
  $('#weer-stand').hidden = !status;
  $('#weer-vak').hidden = !w;
  if (!w) return;
  $('#weer-kop').className = 'k' + w.kan;
  $('#weer-kop').replaceChildren(el('b', {}, w.titel), el('p', {}, weerZin(w)));
  $('#weer-uren').replaceChildren(...w.uren.map(uurBlokje));
  $('#weer-feiten').replaceChildren(
    ...weerFeiten(w).map(([naam, waarde]) => el('div', {}, el('dt', {}, naam), el('dd', {}, waarde))),
  );
}

function toonNachten() {
  const begin = huidigeNacht();
  const knoppen = Array.from({ length: 7 }, (_, i) => {
    const dag = new Date(begin);
    dag.setDate(dag.getDate() + i);
    const sleutel = datumSleutel(dag);
    const periode = donker(dag, staat.plek);
    const w = weerOordeel(periode);
    const { licht } = maan(+dag + HALVE_DAG);
    return el(
      'button',
      {
        class: w ? 'k' + w.kan : '',
        'aria-pressed': String(avondSleutel() === sleutel),
        onclick: () => kiesAvond(sleutel),
      },
      el(
        'span',
        {},
        w && el('i', { class: 'stip' }),
        i ? formatDatum(dag, { weekday: 'short', day: 'numeric' }) : 'Vannacht',
      ),
      el(
        'small',
        {},
        (w ? w.titel : 'Onbekend') + (periode?.grijs ? ', grijs' : ''),
        el('br'),
        `maan ${Math.round(licht * 100)}%`,
      ),
    );
  });
  vervang($('#nachten'), ...knoppen);
}

bijVerandering(() => {
  // pas laden als de eigen locatie bekend is, en opnieuw als die verandert
  if (staat.plekGeladen && !weerIsGevraagd()) laadWeer();
  if (staat.scherm === 'hemelkaart') toonKort();
  if (staat.scherm !== 'nachtplan') return;
  const { titel, tekst } = nachtKop();
  $('#p-titel').textContent = titel;
  $('#p-nacht').textContent = tekst;
  toonWeer();
  toonNachten();
});
