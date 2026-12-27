// Stukjes interface die op meer schermen voorkomen.

import { el, meldFout, vraagKeuze } from '../basis/dom.js';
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

export const cijferTekst = cijfer =>
  cijfer.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Zin over de uitkomst van goedeNacht(). */
export function nachtTekst(n) {
  if (!n) return 'Komt vanaf jouw plek niet vrij en hoog genoeg';
  const weer = !n.weer ? 'als het helder is' : n.weer.kan === 2 ? 'helder voorspeld' : 'misschien helder';
  if (n.goed && n.dag === huidigeNacht()) return `Vannacht is al een goede nacht, ${weer}`;
  const dag = formatDatum(n.dag, { weekday: 'short', day: 'numeric', month: 'short' });
  const { van, tot } = n.A.blok;
  return `${n.goed ? 'Volgende goede nacht' : 'Beste kans'}: ${dag}, ${uurTekst(van)} – ${uurTekst(tot)}, ${weer}`;
}

/** Tabel met aanbevolen instellingen, en een toelichting. */
export function instellingenBlok(o, A) {
  const { blok, kader, metFilter } = A;
  const stand = doelStand(o.id);
  const open = stand && !stand.klaar;
  const duur = minuten => duurTekst(minuten * 60);
  const stuks = Math.round((A.minuten * 60) / A.seconden / 10) * 10;
  let bijTijd = open ? `voor je doel van ${duurTekst(stand.doel)}` : 'of langer';
  if (A.vrijeMinuten && A.vrijeMinuten < A.minuten) {
    bijTijd = `deze nacht ${duur(A.vrijeMinuten)}, verdeel over meer nachten`;
  }
  const rij = (naam, waarde, uitleg) =>
    el('div', {}, el('dt', {}, naam), el('dd', {}, waarde, el('small', {}, uitleg)));

  let wanneer = 'Staat deze nacht niet vrij en hoog genoeg in de bruikbare uren. ';
  if (blok && isNu(blok)) wanneer = `Je kunt nu beginnen, tot ${uurTekst(blok.tot)}. `;
  else if (blok) wanneer = `Begin om ${uurTekst(blok.van)} en ga door tot ${uurTekst(blok.tot)}. `;
  const wolk = blok?.wolk != null ? ` Verwachte bewolking in dit blok: ${Math.round(blok.wolk)}%.` : '';

  return [
    el(
      'dl',
      { class: 'inst' },
      rij('Filter', A.filter, `Lichtvervuilingsfilter ${metFilter ? 'aan' : 'uit'}`),
      rij('Belichting', A.seconden + ' s', `per opname, ±${stuks} stuks`),
      rij(open ? 'Nog nodig' : 'Totale tijd', duur(A.minuten), bijTijd),
      rij('Kader', kader[0], kader[1]),
    ),
    el('p', {}, wanneer + A.tekst + wolk),
  ];
}
