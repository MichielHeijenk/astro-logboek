// Foto op volledig scherm, met inzoomen en twee versies naast elkaar achter een schuif.

import { $, el, vervang } from '../basis/dom.js';
import { registreer } from '../basis/acties.js';
import { Zoomvlak } from '../basis/zoomvlak.js';
import { korteNaam } from '../model/staat.js';
import { fotoUrl } from '../opslag/opslag.js';

const vak = $('#gr-vak');
const links = $('#gr-a');
const rechts = $('#gr-b');
const schuif = $('#gr-schuif');

/** Alle versies van een foto, van nieuw naar oud: [{ naam, foto, sleutel }]. */
export function versiesVan(o) {
  const eerder = o.versies || [];
  return [
    { naam: o.bewerkt ? 'Bewerkt' : 'Foto', foto: o.foto, sleutel: 'nu' },
    ...eerder.map((v, i) => ({
      naam: 'Eerdere versie' + (eerder.length > 1 ? ` ${eerder.length - i}` : ''),
      foto: v.foto,
      sleutel: i,
    })),
    { naam: 'Origineel', foto: o.ruw, sleutel: 'ruw' },
  ].filter(v => v.foto);
}

let versies = [];
let eerste = 0;
let tweede = null; // index van de versie rechts van de schuif, of null
let beurt = 0;

const zoomvlak = new Zoomvlak(vak, {
  grootste: 8,
  grens: () => [vak.clientWidth, vak.clientHeight].map(maat => (maat * (zoomvlak.zoom - 1)) / 2),
  teken: plaats,
  opTik: tik,
  opSlepen(e) {
    if (tweede === null) return;
    const [x] = zoomvlak.vanMidden(e.clientX, e.clientY);
    schuif.value = (x / vak.clientWidth + 0.5) * 100;
    plaats();
  },
});

function plaats() {
  const { zoom, x, y } = zoomvlak;
  const w = vak.clientWidth;
  const deel = schuif.value / 100;
  links.style.transform = rechts.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
  // de knip schaalt mee met de foto, dus reken de schuif terug naar de foto
  const knip = (((w * deel - w / 2 - x) / zoom + w / 2) / w) * 100;
  rechts.style.clipPath = `inset(0 0 0 ${Math.max(0, Math.min(100, knip))}%)`;
  $('#gr-lijn').style.left = deel * 100 + '%';
  vak.style.cursor = zoom > 1 ? 'grab' : 'default';
}

let vorigeTik = 0;
function tik(e) {
  if (e.timeStamp - vorigeTik > 320) {
    vorigeTik = e.timeStamp;
    return;
  }
  vorigeTik = 0;
  if (zoomvlak.zoom > 1) zoomvlak.herstel();
  else zoomvlak.vergroot(2.5, ...zoomvlak.vanMidden(e.clientX, e.clientY));
}

async function laad() {
  const deze = ++beurt; // een trage foto mag een later gekozen foto niet vervangen
  const vergelijken = tweede !== null;
  const melding = $('#gr-let');
  melding.hidden = true;
  for (const e of [rechts, schuif, $('#gr-lijn'), $('#gr-namen')]) e.hidden = !vergelijken;
  const paren = [[links, versies[eerste]], ...(vergelijken ? [[rechts, versies[tweede]]] : [])];
  if (vergelijken) {
    $('#gr-links').textContent = versies[eerste].naam;
    $('#gr-rechts').textContent = versies[tweede].naam;
  }
  toonKnoppen();
  plaats();
  for (const [img, versie] of paren) {
    img.removeAttribute('src');
    img.alt = versie.naam;
  }
  try {
    const adressen = await Promise.all(paren.map(([, versie]) => fotoUrl(versie.foto)));
    if (deze !== beurt) return;
    await Promise.all(
      paren.map(([img], i) => {
        img.src = adressen[i];
        return img.decode();
      }),
    );
  } catch {
    if (deze !== beurt) return;
    melding.textContent =
      'Deze foto is nu niet op te halen. Controleer je verbinding en probeer het opnieuw.';
    melding.hidden = false;
    return;
  }
  if (deze !== beurt || !vergelijken) return;
  const verhouding = img => img.naturalWidth / img.naturalHeight;
  if (Math.abs(verhouding(links) / verhouding(rechts) - 1) >= 0.03) {
    melding.textContent = "De twee foto's hebben een andere uitsnede, dus ze vallen niet precies samen.";
    melding.hidden = false;
  }
}

function toonKnoppen() {
  const kies = i => () => {
    if (tweede !== null && i !== eerste) tweede = i;
    else [eerste, tweede] = [i, null];
    laad();
  };
  const vergelijk = () => {
    const laatste = versies.length - 1;
    if (tweede !== null) tweede = null;
    else if (eerste === laatste) [eerste, tweede] = [0, laatste];
    else tweede = laatste;
    laad();
  };
  vervang(
    $('#gr-knoppen'),
    ...versies.map((v, i) =>
      el('button', { 'aria-pressed': String(i === eerste || i === tweede), onclick: kies(i) }, v.naam),
    ),
    versies.length > 1 &&
      el(
        'button',
        { class: tweede === null ? 'hoofd' : '', onclick: vergelijk },
        tweede === null ? 'Vergelijken' : 'Stop vergelijken',
      ),
  );
}

function toonFoto(opname, { sleutel = 'nu', vergelijken = false } = {}) {
  versies = versiesVan(opname);
  if (!versies.length) return;
  eerste = Math.max(
    0,
    versies.findIndex(v => v.sleutel === sleutel),
  );
  tweede = null;
  if (vergelijken && versies.length > 1) [eerste, tweede] = [0, versies.length - 1];
  $('#gr-titel').textContent = korteNaam(opname.obj);
  schuif.value = 50;
  $('#d-beeld').showModal();
  zoomvlak.herstel();
  laad();
}
registreer({ toonFoto });

schuif.oninput = plaats;
$('#gr-in').onclick = () => zoomvlak.vergroot(1.6);
$('#gr-uit').onclick = () => zoomvlak.vergroot(1 / 1.6);
$('#d-beeld').addEventListener('close', () => beurt++);
new ResizeObserver(() => $('#d-beeld').open && zoomvlak.bijwerken()).observe(vak);
