// Scherm "Hemelkaart": bediening van de draaibare kaart.

import { $, el, toast, vraagKeuze } from '../basis/dom.js';
import { icoon } from '../basis/iconen.js';
import { datumSleutel, uurTekst } from '../basis/tekst.js';
import { openObject, registreer } from '../basis/acties.js';
import { Zoomvlak } from '../basis/zoomvlak.js';
import { CATALOGUS } from '../hemel/catalogus.js';
import { zoekObjecten } from '../hemel/objecten.js';
import {
  bijVerandering,
  hemelobject,
  mooisteOpname,
  objectNaam,
  staat,
  vastgelegdeObjecten,
} from '../model/staat.js';
import { bekendAdres, fotoUrl } from '../opslag/opslag.js';
import { avond, avondSleutel, kiesAvond } from '../plan/nachten.js';
import { avondNaam, nachtFeiten } from './nachtpaneel.js';
import { openKalender } from './onderdelen.js';
import { projecteer, tekenKaart } from './kaarttekening.js';

const canvas = $('#kaart');
const tip = $('#tip');
const schuif = $('#t-uur');
let punten = [];

// ---------- gekozen tijdstip: de schuif loopt van 16 uur tot 8 uur

const PER_UUR = 9;
const TIEN_UUR = 6 * PER_UUR;
let zelfGeschoven = false;

function tijdstip() {
  const d = new Date(avond());
  d.setHours(16, Math.round(((schuif.value / PER_UUR) * 60) / 5) * 5);
  return +d;
}
/** Zolang er niet zelf is geschoven staat de kaart op nu, of overdag op 10 uur 's avonds. */
function zetSchuif() {
  if (zelfGeschoven) return;
  const nu = new Date();
  const uren = (nu - new Date(avond()).setHours(16)) / 3_600_000;
  const isAvond = uren >= 1 && uren < 16;
  schuif.value = isAvond ? Math.round(uren * PER_UUR) : TIEN_UUR;
}

// ---------- tekenen

const afbeeldingen = new Map();
function miniatuur(id) {
  const klaar = afbeeldingen.get(id);
  if (klaar) return klaar.complete && klaar.naturalWidth ? klaar : null;
  if (bekendAdres(id)) {
    const img = new Image();
    img.onload = tekenStraks;
    img.src = bekendAdres(id);
    afbeeldingen.set(id, img);
  } else {
    // na een mislukking probeert de opslag het zelf een tijdje niet opnieuw
    fotoUrl(id).then(tekenStraks, () => {});
  }
  return null;
}

let aangevraagd = 0;
function tekenStraks() {
  aangevraagd ||= requestAnimationFrame(() => {
    aangevraagd = 0;
    if (staat.scherm === 'hemelkaart') tekenNu();
  });
}
function tekenNu() {
  const gedaan = vastgelegdeObjecten();
  canvas.style.touchAction = vlak.zoom > 1 ? 'none' : 'pan-y';
  punten = tekenKaart(canvas, vlak, {
    t: tijdstip(),
    plek: staat.plek,
    metNamen: $('#k-namen').checked,
    vastgelegd: [...gedaan].flatMap(id => {
      const object = hemelobject(id);
      const foto = mooisteOpname(id)?.thumb;
      return object ? [{ object, naam: objectNaam(id), foto: foto && miniatuur(foto) }] : [];
    }),
    open: $('#k-leeg').checked
      ? CATALOGUS.filter(o => !gedaan.has(o.id)).map(object => ({
          object,
          naam: objectNaam(object.id),
          opLijst: staat.wensen.has(object.id),
        }))
      : [],
  });
}

// ---------- bediening

const maat = () => Math.min(canvas.clientWidth, canvas.clientHeight);
const vlak = new Zoomvlak(canvas, {
  grootste: 14,
  grens: () => [(maat() * vlak.zoom) / 2, (maat() * vlak.zoom) / 2],
  teken: tekenStraks,
  opBegin: () => (tip.hidden = true),
  opWijzen: toonTip,
  opTik: tik,
});

/** Objecten bij een schermpunt, dichtstbijzijnde eerst. d is de afstand tot de rand van het rondje. */
function raak(e, ruimte) {
  const [x, y] = vlak.vanMidden(e.clientX, e.clientY);
  return punten
    .map(p => ({ ...p, d: Math.hypot(p.x + vlak.x - x, p.y + vlak.y - y) - p.r }))
    .filter(p => p.d < ruimte)
    .sort((a, b) => a.d - b.d);
}

function toonTip(e) {
  const p = raak(e, 8)[0];
  tip.hidden = !p;
  canvas.style.cursor = p ? 'pointer' : 'grab';
  if (!p) return;
  tip.textContent = p.tekst;
  tip.style.left = p.x + vlak.x + canvas.clientWidth / 2 + 'px';
  tip.style.top = p.y + vlak.y + canvas.clientHeight / 2 - p.r + 'px';
}

const INZOOMEN = '+zoom';
/** Een tik op een groepje geeft een keuzelijst; midden op een eigen foto opent die meteen. */
async function tik(e) {
  const muis = e.pointerType === 'mouse';
  let dichtbij = raak(e, muis ? 4 : 14);
  if (!dichtbij.length) dichtbij = raak(e, muis ? 8 : 20).slice(0, 1);
  if (!dichtbij.length) return;
  const punt = vlak.vanMidden(e.clientX, e.clientY);
  let id = dichtbij.length === 1 ? dichtbij[0].id : dichtbij.find(p => p.foto && p.d < -5)?.id;
  id ??= await vraagKeuze('Welk object bedoel je?', '', [
    ...dichtbij.slice(0, 8).map(p => [p.tekst, p.id]),
    ...(vlak.zoom < 10 ? [['Hier inzoomen', INZOOMEN, 'hoofd']] : []),
  ]);
  if (id === INZOOMEN) vlak.vergroot(2.5, ...punt);
  else if (id === 'maan') toast(dichtbij.find(p => p.id === 'maan').tekst);
  else if (id) openObject(id);
}

function toonOpKaart(id) {
  const object = hemelobject(id);
  if (!object) return;
  const [x, y] = projecteer(object, tijdstip(), staat.plek, maat());
  vlak.zetOp(4, -x * 4, -y * 4);
}
registreer({ toonOpKaart });

canvas.onpointerleave = () => (tip.hidden = true);
$('#z-in').onclick = () => vlak.vergroot(1.6);
$('#z-uit').onclick = () => vlak.vergroot(1 / 1.6);
$('#z-nul').onclick = () => vlak.herstel();
new ResizeObserver(tekenStraks).observe(canvas);
document.fonts?.ready.then(tekenStraks);

$('#k-zoek').onchange = async e => {
  const tekst = e.target.value;
  e.target.value = '';
  if (!tekst.trim()) return;
  const gevonden = zoekObjecten(tekst, [...vastgelegdeObjecten()]);
  if (!gevonden.length) return toast(`"${tekst}" staat niet in de catalogus of je logboek`);
  const id =
    gevonden.length === 1
      ? gevonden[0]
      : await vraagKeuze(
          'Welk object bedoel je?',
          '',
          gevonden.slice(0, 12).map(x => [objectNaam(x), x]),
        );
  if (!id) return;
  toonOpKaart(id);
  openObject(id);
};
schuif.oninput = () => {
  zelfGeschoven = true;
  $('#t-uit').value = uurTekst(tijdstip());
  tekenStraks();
};
$('#t-dag').onchange = e => kiesAvond(e.target.value);
openKalender($('#t-dag'));
const schuifAvond = dagen => () => {
  const dag = new Date(avond());
  dag.setDate(dag.getDate() + dagen);
  kiesAvond(datumSleutel(dag));
};
$('#t-terug').append(icoon('links'));
$('#t-verder').append(icoon('rechts'));
$('#t-terug').onclick = schuifAvond(-1);
$('#t-verder').onclick = schuifAvond(1);
$('#k-leeg').onchange = $('#k-namen').onchange = tekenStraks;
$('#objecten').append(...CATALOGUS.map(o => el('option', { value: o.naam ? `${o.id} ${o.naam}` : o.id })));

bijVerandering(() => {
  if (staat.scherm !== 'hemelkaart') return;
  zetSchuif();
  $('#t-dag').value = avondSleutel();
  $('#t-uit').value = uurTekst(tijdstip());
  $('#t-datum span').textContent = avondNaam(avond());
  $('#nacht').replaceChildren(...nachtFeiten(avond()));
  tekenStraks();
});
