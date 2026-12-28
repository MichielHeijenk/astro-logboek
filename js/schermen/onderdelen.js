// Stukjes interface die op meer schermen voorkomen.

import { el, meldFout, vraagKeuze } from '../basis/dom.js';
import { icoon } from '../basis/iconen.js';
import { duurTekst, formatDatum, uurTekst } from '../basis/tekst.js';
import { doelStand, staat, wisselWens } from '../model/staat.js';
import { bekendAdres, fotoUrl } from '../opslag/opslag.js';
import { huidigeNacht } from '../plan/nachten.js';

// ---------- foto's

const inBeeld = new IntersectionObserver(
  items => {
    for (const { isIntersecting, target } of items) {
      if (!isIntersecting) continue;
      inBeeld.unobserve(target);
      target.laadFoto?.();
    }
  },
  { rootMargin: '300px' },
);

/** Afbeelding die pas wordt opgehaald als hij bijna in beeld is. Lukt dat niet, dan komt er een tekst. */
export function fotoBeeld(id, alt, { vervanging = 'Foto nu niet beschikbaar', direct = false } = {}) {
  const img = el('img', { alt });
  if (bekendAdres(id)) {
    img.src = bekendAdres(id);
    return img;
  }
  img.laadFoto = () =>
    fotoUrl(id).then(
      adres => (img.src = adres),
      () => img.replaceWith(...(vervanging ? [el('small', { class: 'zacht' }, vervanging)] : [])),
    );
  if (direct) img.laadFoto();
  else inBeeld.observe(img);
  return img;
}

export const fotoVak = (id, alt) =>
  el('div', { class: 'beeld' }, id ? fotoBeeld(id, alt) : el('small', { class: 'zacht' }, 'Nog geen foto'));

/** Vraagt wat er met de vorige bewerking moet gebeuren. Geeft null bij annuleren. */
export const vraagVorigeBewerking = () =>
  vraagKeuze(
    'Je hebt al een bewerkte foto',
    'Wil je de vorige bewerking bewaren? Je kunt later tussen de versies wisselen.',
    [
      ['Allebei bewaren', 'beide', 'hoofd'],
      ['Vorige vervangen', 'vervang'],
    ],
  );

// ---------- lijst en doelen

export const lijstKnop = id =>
  el(
    'button',
    { onclick: () => wisselWens(id).catch(meldFout) },
    staat.wensen.has(id) ? 'Van mijn lijst halen' : 'Op mijn lijst zetten',
  );

export function doelBalk({ deel, klaar }) {
  const balk = el('i', { class: 'doelbalk' + (klaar ? ' klaar' : '') });
  balk.style.setProperty('--w', deel * 100 + '%');
  return balk;
}
export const doelTekst = ({ klaar, gehaald, doel, rest }) =>
  klaar
    ? `Gehaald: ${duurTekst(gehaald)} van ${duurTekst(doel)}`
    : `${gehaald ? duurTekst(gehaald) : 'Nog niets'} van ${duurTekst(doel)}, nog ${duurTekst(rest)}`;

// ---------- advies

const isNu = blok => blok.van <= Date.now() + 600_000 && blok.tot > Date.now();
export const tijdvakTekst = blok =>
  isNu(blok) ? `nu tot ${uurTekst(blok.tot)}` : `${uurTekst(blok.van)} – ${uurTekst(blok.tot)}`;

const cijferTekst = cijfer =>
  cijfer.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Cijfer in een ring die zover gevuld is als het cijfer hoog is. */
export function cijferRing(cijfer) {
  const ring = el('b', { class: 'cijfer' }, cijfer == null ? '–' : cijferTekst(cijfer));
  ring.style.setProperty('--p', (cijfer ?? 0) * 10 + '%');
  return ring;
}

/** Gegeven met een icoon; de uitleg staat er klein onder. */
export const feit = (teken, tekst, uitleg) =>
  el(
    'span',
    { class: 'feit' },
    typeof teken === 'string' ? icoon(teken) : teken,
    el('span', {}, el('b', {}, tekst), uitleg && el('small', {}, uitleg)),
  );

/** Uitkomst van goedeNacht() in een paar woorden. */
export function nachtTekst(n) {
  if (!n) return 'Komt niet hoog genoeg';
  const weer = !n.weer ? '' : n.weer.kan === 2 ? ', helder' : ', wisselend';
  if (n.goed && n.dag === huidigeNacht()) return 'Vannacht' + weer;
  const dag = formatDatum(n.dag, { weekday: 'short', day: 'numeric', month: 'short' });
  const { van, tot } = n.A.blok;
  return `${n.goed ? '' : 'Beste kans '}${dag}, ${uurTekst(van)} – ${uurTekst(tot)}${weer}`;
}

/** Aanbevolen instellingen als feiten, met alleen de tips die ertoe doen. */
export function instellingenBlok(o, A) {
  const stand = doelStand(o.id);
  const open = stand && !stand.klaar;
  const teKort = A.vrijeMinuten && A.vrijeMinuten < A.minuten;
  const stuks = Math.round((A.minuten * 60) / A.seconden / 10) * 10;
  return [
    el(
      'div',
      { class: 'feiten' },
      feit('filter', A.metFilter ? 'LP-filter aan' : 'LP-filter uit'),
      feit('foto', `${stuks} × ${A.seconden} s`),
      feit(
        'klok',
        duurTekst(A.minuten * 60),
        teKort ? `deze nacht ${duurTekst(A.vrijeMinuten * 60)}` : open ? 'nog voor je doel' : '',
      ),
      feit('kader', A.kader),
    ),
    A.tips.length && el('ul', { class: 'tips' }, ...A.tips.map(tip => el('li', {}, tip))),
  ].filter(Boolean);
}

/** Datumveld dat eruitziet als een knop; een klik opent meteen de kalender. */
export function openKalender(invoer) {
  invoer.onclick = () => {
    try {
      invoer.showPicker?.();
    } catch {
      // dan opent de browser hem zelf
    }
  };
  return invoer;
}
