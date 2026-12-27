// Venster om een belichtingsdoel in te stellen.

import { $, el, meldFout, toast } from '../basis/dom.js';
import { duurTekst, getalTekst } from '../basis/tekst.js';
import { registreer } from '../basis/acties.js';
import { OBJECT } from '../hemel/catalogus.js';
import { belichtingVan, bewaarDoel, korteNaam, staat, wisDoel } from '../model/staat.js';
import { aanbevolenMinuten } from '../plan/advies.js';

const venster = $('#d-doel');
const veld = $('#g-uren');
let voor = null;

function kiesDoel(id) {
  voor = id;
  const gehaald = belichtingVan(id);
  const start = OBJECT[id] ? Math.max(0.5, Math.round(aanbevolenMinuten(OBJECT[id]) / 30) / 2) : 2;
  $('#g-titel').textContent = 'Belichtingsdoel voor ' + korteNaam(id);
  $('#g-tekst').textContent =
    (gehaald ? `Je hebt al ${duurTekst(gehaald)}. ` : '') +
    'Alle opnames van dit object tellen mee, van alle nachten samen.';
  veld.value = staat.doelen.get(id) || '';
  const voorstellen = [
    ['Goede start', start],
    ['Mooi detail', start * 2],
    ['Diep', start * 4],
  ];
  $('#g-snel').replaceChildren(
    ...voorstellen.map(([naam, uren]) =>
      el('button', { type: 'button', onclick: () => (veld.value = uren) }, `${naam}: ${getalTekst(uren)} u`),
    ),
  );
  $('#g-weg').hidden = !staat.doelen.has(id);
  venster.showModal();
}
registreer({ kiesDoel });

$('#g-form').onsubmit = async e => {
  e.preventDefault();
  const uren = +veld.value.replace(',', '.');
  if (!(uren > 0 && uren <= 200)) return veld.focus();
  try {
    await bewaarDoel(voor, uren);
    venster.close();
    toast('Doel bewaard');
  } catch (fout) {
    meldFout(fout);
  }
};

$('#g-weg').onclick = async () => {
  const id = voor;
  const uren = staat.doelen.get(id);
  try {
    await wisDoel(id);
    venster.close();
    toast('Doel verwijderd', { actie: () => bewaarDoel(id, uren).catch(meldFout) });
  } catch (fout) {
    meldFout(fout);
  }
};
