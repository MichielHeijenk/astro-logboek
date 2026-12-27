// Formulier om een opname met de hand toe te voegen of aan te passen.

import { $, bewaakVenster, vervang, el, toast } from '../basis/dom.js';
import { tijdVeld } from '../basis/tekst.js';
import { openObject, registreer } from '../basis/acties.js';
import { leesFoto, maakFotopaar } from '../beeld/foto.js';
import { herkenObject } from '../hemel/objecten.js';
import { metBewerking } from '../model/bewerking.js';
import { nieuwId } from '../model/opname.js';
import { bijVerandering, staat } from '../model/staat.js';
import { bewaar, wisFotos } from '../opslag/opslag.js';
import { vraagVorigeBewerking } from './onderdelen.js';

const venster = $('#d-form');
const formulier = $('#form');
const TEKSTVELDEN = ['filter', 'plek', 'bewerking', 'notitie'];
const GETALVELDEN = ['exp', 'aantal', 'bortle', 'ster'];
const veld = naam => $('#w-' + naam);

let opname = null; // null bij een nieuwe opname
let beginstand = '';
const inhoud = () => JSON.stringify([...formulier.elements].map(e => e.value));

function openFormulier(o, obj = '') {
  opname = o;
  const waarden = o ?? { obj, exp: 10, plek: staat.plek.naam };
  $('#f-titel').textContent = o ? 'Opname bewerken' : 'Opname toevoegen';
  $('#w-fout').hidden = true;
  for (const naam of ['obj', ...TEKSTVELDEN, ...GETALVELDEN]) veld(naam).value = waarden[naam] ?? '';
  veld('start').value = waarden.start ? tijdVeld(waarden.start) : '';
  veld('foto').value = '';
  beginstand = inhoud();
  venster.showModal();
}
registreer({ openFormulier });

const meldInvoerfout = tekst => {
  $('#w-fout').textContent = tekst;
  $('#w-fout').hidden = false;
};

/** Velden uit het formulier, met begin, eind en totaal alleen opnieuw berekend als er iets is veranderd. */
function leesVelden() {
  const uit = { obj: herkenObject(veld('obj').value) };
  for (const naam of TEKSTVELDEN) uit[naam] = veld(naam).value.trim();
  for (const naam of GETALVELDEN) uit[naam] = veld(naam).value === '' ? null : +veld(naam).value;

  const { exp, aantal } = uit;
  const zelfdeBelichting = opname && exp === (opname.exp ?? null) && aantal === (opname.aantal ?? null);
  uit.totaal = zelfdeBelichting ? opname.totaal : exp && aantal ? exp * aantal : null;

  const start = veld('start').value ? +new Date(veld('start').value) : null;
  const zelfdeTijd = opname?.start && start && Math.abs(start - opname.start) < 60_000; // het veld kent geen seconden
  if (!zelfdeTijd) {
    Object.assign(uit, {
      start,
      eind: start && uit.totaal ? start + uit.totaal * 1000 : null,
      geschat: false,
    });
  }
  return uit;
}

formulier.onsubmit = async e => {
  e.preventDefault();
  const velden = leesVelden();
  if (!velden.obj) return meldInvoerfout('Vul in welk object dit is.');
  if (velden.bortle != null && !(velden.bortle >= 1 && velden.bortle <= 9)) {
    return meldInvoerfout('De Bortle-klasse loopt van 1 tot en met 9.');
  }
  const knop = $('#w-klaar');
  knop.disabled = true;
  try {
    let basis = opname ?? { id: nieuwId(), foto: null, thumb: null, gemaakt: Date.now() };
    let vervallen = [];
    const bestand = veld('foto').files[0];
    if (bestand) {
      const hoe = basis.bewerkt ? await vraagVorigeBewerking() : 'beide';
      if (!hoe) return;
      const fotopaar = await maakFotopaar(await leesFoto(bestand));
      ({ nieuw: basis, weg: vervallen } = await metBewerking(basis, fotopaar, hoe));
    }
    await bewaar('opnames/' + basis.id, { ...basis, ...velden });
    await wisFotos(vervallen);
    beginstand = inhoud();
    venster.close();
    if ($('#d-object').open) openObject(velden.obj, basis.id);
    toast('Opname bewaard');
  } catch (fout) {
    meldInvoerfout('Bewaren is niet gelukt: ' + fout.message);
  } finally {
    knop.disabled = false;
  }
};

bewaakVenster('#d-form', {
  waarschuwing: () => inhoud() !== beginstand && 'Je hebt iets ingevuld dat nog niet is bewaard.',
});

bijVerandering(() => {
  const plekken = new Set([staat.plek.naam, ...staat.opnames.map(o => o.plek)].filter(Boolean));
  vervang($('#plekken'), ...[...plekken].map(value => el('option', { value })));
});
