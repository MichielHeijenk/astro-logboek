// Kleine hulpfuncties voor de pagina: elementen maken, meldingen en vraagvensters.
// Tekst gaat altijd via tekstknopen en nooit via innerHTML, zodat gegevens nooit als opmaak worden gelezen.

export const $ = selector => document.querySelector(selector);

/** Maakt een element. Eigenschappen die met "on" beginnen zijn handlers; null en false worden overgeslagen. */
export function el(naam, eigenschappen = {}, ...inhoud) {
  const e = document.createElement(naam);
  for (const [sleutel, waarde] of Object.entries(eigenschappen)) {
    if (sleutel.startsWith('on')) e[sleutel] = waarde;
    else if (sleutel === 'class') e.className = waarde;
    else if (waarde != null && waarde !== false) e.setAttribute(sleutel, waarde === true ? '' : waarde);
  }
  e.append(...inhoud.filter(x => x != null && x !== false));
  return e;
}

export function svg(naam, eigenschappen = {}, tekst) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', naam);
  for (const [sleutel, waarde] of Object.entries(eigenschappen)) e.setAttribute(sleutel, waarde);
  if (tekst) e.textContent = tekst;
  return e;
}

const FOCUSBAAR = 'button, input, select, textarea, a[href], summary';

/** Vervangt de inhoud en houdt de toetsenbordfocus op dezelfde plek in het vak. */
export function vervang(vak, ...inhoud) {
  const actief = vak.contains(document.activeElement) ? document.activeElement : null;
  const plek = actief ? [...vak.querySelectorAll(FOCUSBAAR)].indexOf(actief) : -1;
  vak.replaceChildren(...inhoud.filter(x => x != null && x !== false));
  if (plek < 0) return;
  const opnieuw = [...vak.querySelectorAll(FOCUSBAAR)];
  opnieuw[Math.min(plek, opnieuw.length - 1)]?.focus({ preventScroll: true });
}

// ---------- melding onderin, eventueel met "Ongedaan maken"

const bovensteVenster = () => [...document.querySelectorAll('dialog[open]')].pop() || document.body;
let toastKlok;
let toastAfloop = null;

function sluitToast(uitvoeren = true) {
  clearTimeout(toastKlok);
  const t = $('#toast');
  if (t.matches(':popover-open')) t.hidePopover();
  const afloop = toastAfloop;
  toastAfloop = null;
  if (uitvoeren) afloop?.();
}

/**
 * @param {string} tekst
 * @param {{knop?: string, actie?: Function, afloop?: Function, blijf?: boolean}} [opties]
 *   actie: wat de knop doet; afloop: wat er gebeurt als de knop niet is gebruikt.
 */
export function toast(tekst, { knop = 'Ongedaan maken', actie, afloop, blijf } = {}) {
  sluitToast();
  toastAfloop = afloop ?? null;
  const t = $('#toast');
  const b = t.querySelector('button');
  t.firstElementChild.textContent = tekst;
  b.textContent = knop;
  b.hidden = !actie;
  b.onclick = () => {
    sluitToast(false);
    actie();
  };
  // een melding buiten het bovenste venster is niet aan te klikken
  bovensteVenster().append(t);
  t.showPopover();
  if (!blijf) toastKlok = setTimeout(sluitToast, actie ? 8000 : 4000);
}

export const meldFout = fout => {
  console.warn(fout);
  toast('Dat is niet gelukt: ' + (fout?.message || 'onbekende fout'));
};

/** Balk bovenin voor een toestand die blijft bestaan, bijvoorbeeld een verlopen sleutel. */
export function melding(tekst, bron = 'algemeen') {
  const m = $('#melding');
  if (!tekst && m.dataset.bron !== bron) return;
  m.textContent = tekst || '';
  m.hidden = !tekst;
  m.dataset.bron = tekst ? bron : '';
}

// ---------- vensters

/** Vraag met knoppen. Geeft de gekozen waarde, of null bij annuleren, Esc of de terugknop. */
export function vraagKeuze(titel, tekst, opties) {
  return new Promise(klaar => {
    const d = $('#d-vraag');
    let keuze = null;
    $('#q-titel').textContent = titel;
    $('#q-tekst').textContent = tekst;
    $('#q-tekst').hidden = !tekst;
    const kies = waarde => () => {
      keuze = waarde;
      d.close();
    };
    $('#q-knoppen').replaceChildren(
      ...opties.map(([label, waarde, stijl]) =>
        el('button', { class: stijl || '', onclick: kies(waarde) }, label),
      ),
      el('button', { class: 'kaal', onclick: () => d.close() }, 'Annuleren'),
    );
    d.onclose = () => klaar(keuze);
    d.showModal();
  });
}

const bewaakt = new Map();

/** Vraagt eerst om bevestiging als een venster dichtgaat terwijl er iets verloren zou gaan. */
export function bewaakVenster(selector, { waarschuwing, opruimen }) {
  const venster = $(selector);
  bewaakt.set(venster, { waarschuwing, opruimen });
  venster.addEventListener('cancel', e => {
    if (e.target !== venster || !waarschuwing()) return;
    e.preventDefault();
    sluitVenster(venster);
  });
}

export async function sluitVenster(venster) {
  const { waarschuwing, opruimen } = bewaakt.get(venster) || {};
  const tekst = waarschuwing?.();
  if (tekst) {
    const keuze = await vraagKeuze('Wijzigingen weggooien?', tekst, [
      ['Weggooien', 'weg'],
      ['Verder bewerken', null, 'hoofd'],
    ]);
    if (keuze !== 'weg') return;
  }
  opruimen?.();
  venster.close();
}

export function startVensters() {
  for (const knop of document.querySelectorAll('[data-dicht]')) {
    knop.onclick = () => sluitVenster(knop.closest('dialog'));
  }
  for (const venster of document.querySelectorAll('dialog')) {
    venster.addEventListener('close', () => {
      // een lopende melding verhuist mee naar het venster eronder
      const t = $('#toast');
      if (!venster.contains(t)) return;
      bovensteVenster().append(t);
      if (toastAfloop || !t.querySelector('button').hidden) t.showPopover();
    });
  }
}
