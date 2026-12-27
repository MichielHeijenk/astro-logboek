// Scherm "Logboek": galerij met zoeken, filteren en sorteren.

import { $, el, vervang } from '../basis/dom.js';
import { datumTekst, duurTekst } from '../basis/tekst.js';
import { openObject } from '../basis/acties.js';
import { OBJECT, SOORTEN } from '../hemel/catalogus.js';
import { plat } from '../hemel/objecten.js';
import { bijVerandering, korteNaam, objectNaam, staat } from '../model/staat.js';
import { fotoVak } from './onderdelen.js';

const VOLGORDE = {
  nieuw: (a, b) => (b.start || 0) - (a.start || 0),
  oud: (a, b) => (a.start || Infinity) - (b.start || Infinity) || 0,
  lang: (a, b) => (b.totaal || 0) - (a.totaal || 0),
  ster: (a, b) => (b.ster || 0) - (a.ster || 0),
};

function voldoet(o, zoek, soort) {
  if (soort && (OBJECT[o.obj]?.t || 'x') !== soort) return false;
  if (!zoek) return true;
  const tekst = [objectNaam(o.obj), o.plek, o.notitie, o.bewerking, o.filter].join(' ');
  const kaal = plat(zoek);
  return tekst.toLowerCase().includes(zoek) || (kaal !== '' && plat(tekst).includes(kaal));
}

const tegel = o =>
  el(
    'button',
    { class: 'foto', onclick: () => openObject(o.obj, o.id) },
    fotoVak(o.thumb, 'Foto van ' + objectNaam(o.obj)),
    el('h3', {}, korteNaam(o.obj)),
    el(
      'small',
      { class: 'zacht' },
      [OBJECT[o.obj]?.naam && o.obj, datumTekst(o.start), o.totaal && duurTekst(o.totaal)]
        .filter(Boolean)
        .join(', '),
    ),
  );

function toonLogboek() {
  if (staat.scherm !== 'logboek') return;
  const zoek = $('#f-zoek').value.trim().toLowerCase();
  const soort = $('#f-soort').value;
  const gevonden = staat.opnames.filter(o => voldoet(o, zoek, soort)).sort(VOLGORDE[$('#f-sort').value]);
  const leeg = !staat.opnames.length;
  $('#leeg').hidden = !staat.geladen || !leeg;
  $('#filters').hidden = leeg;
  let tekst = '';
  if (!staat.geladen) tekst = 'Je logboek wordt geladen.';
  else if (!leeg && !gevonden.length) tekst = 'Geen opnames gevonden met deze zoekopdracht.';
  vervang($('#galerij'), ...gevonden.map(tegel), tekst && el('p', { class: 'zacht' }, tekst));
}

$('#f-soort').append(
  el('option', { value: '' }, 'Alles'),
  ...Object.entries(SOORTEN).map(([soort, naam]) => el('option', { value: soort }, naam)),
);
$('#f-zoek').oninput = $('#f-soort').onchange = $('#f-sort').onchange = toonLogboek;
bijVerandering(toonLogboek);
