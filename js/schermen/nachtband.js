// De nacht in één beeld, van zonsondergang tot zonsopkomst. Van boven naar beneden: de lucht met de maan,
// de bewolking per uur, de beste uren en de planning.

import { $, el, svg } from '../basis/dom.js';
import { icoon, maanIcoon } from '../basis/iconen.js';
import { uurTekst } from '../basis/tekst.js';
import { hoogte, maan, middag, zon } from '../hemel/sterrenkunde.js';
import { staat } from '../model/staat.js';

const UUR = 3_600_000;
const STAP = 600_000;
const B = 1000; // breedte van het tekenvlak; de band rekt mee met het scherm
const H = 100;

/** Kleur van de lucht bij een zonshoogte. In CSS, zodat de rode nachtstand ook werkt. */
const LUCHT = [
  [0, '--lucht-op'],
  [-6, '--lucht-blauw'],
  [-12, '--lucht-diep'],
  [-18, '--lucht-nacht'],
];

/** Sterren op vaste plekken, zodat ze niet verspringen bij opnieuw tekenen. */
const STERREN = Array.from({ length: 46 }, (_, i) => [
  ((i * 0.618034) % 1) * 100,
  ((i * 0.381966 * 3.7) % 1) * 82 + 6,
  i % 7 === 0 ? 3 : 2,
]);

/** Zonsondergang en -opkomst; blijft de zon op of onder, dan een vaste periode rond middernacht. */
function venster(dag) {
  const begin = middag(dag);
  const onder = [];
  for (let t = begin; t <= begin + 24 * UUR; t += STAP) if (hoogte(zon(t), t, staat.plek) < 0) onder.push(t);
  return onder.length > 6 ? [onder[0], onder.at(-1)] : [begin + 9 * UUR, begin + 15 * UUR];
}

/** Oordeel per uur, voor de schermlezer; op het scherm is dat de kleur van de staaf. */
const STAND = ['onbruikbaar', 'twijfel', 'helder'];

const pad = punten => punten.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

export function toonNachtband({ dag, periode, weer }, planning) {
  const [van, tot] = venster(dag);
  const deel = t => (t - van) / (tot - van);
  const procent = t => Math.max(0, Math.min(1, deel(t))) * 100;
  const tijden = [];
  for (let t = van; t < tot; t += STAP) tijden.push(t);
  tijden.push(tot);

  const kleuren = tijden
    .filter((_, i) => i % 2 === 0 || i === tijden.length - 1)
    .map(t => {
      const z = hoogte(zon(t), t, staat.plek);
      const i = LUCHT.findIndex(([grens]) => z >= grens);
      if (i === 0) return `var(${LUCHT[0][1]}) ${procent(t)}%`;
      if (i < 0) return `var(${LUCHT.at(-1)[1]}) ${procent(t)}%`;
      const mix = ((LUCHT[i - 1][0] - z) / (LUCHT[i - 1][0] - LUCHT[i][0])) * 100;
      return `color-mix(in oklab, var(${LUCHT[i][1]}) ${mix.toFixed(0)}%, var(${LUCHT[i - 1][1]})) ${procent(t)}%`;
    });
  const lucht = $('#band-lucht');
  lucht.style.background = `linear-gradient(90deg, ${kleuren.join(', ')})`;

  const op = (naam, klasse, links, stijl = {}, ...inhoud) => {
    const e = el(naam, { class: klasse }, ...inhoud);
    Object.assign(e.style, { left: links + '%' }, stijl);
    return e;
  };
  const breedte = (a, b) => procent(b) - procent(a) + '%';

  // lucht: sterren als het donker is, en de baan van de maan met een maantje op het hoogste punt
  const sterren = STERREN.filter(([x]) => {
    const t = van + (x / 100) * (tot - van);
    return hoogte(zon(t), t, staat.plek) < -9;
  }).map(([x, y, r]) => op('i', 'band-ster', x, { top: y + '%', width: r + 'px', height: r + 'px' }));
  const vlak = svg('svg', { viewBox: `0 0 ${B} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const maanLijn = tijden
    .map(t => ({ t, h: hoogte(maan(t), t, staat.plek) }))
    .filter(({ h }) => h > 0)
    .map(({ t, h }) => ({ t, x: deel(t) * B, y: H - (h / 80) * H }));
  let maantje = null;
  if (maanLijn.length > 1) {
    vlak.append(svg('path', { d: pad(maanLijn.map(p => [p.x, p.y])), class: 'band-maan' }));
    const top = maanLijn.reduce((a, b) => (b.y < a.y ? b : a));
    maantje = op(
      'span',
      'band-maantje',
      procent(top.t),
      { top: (top.y / H) * 100 + '%' },
      maanIcoon(maan(top.t)),
    );
  }
  lucht.replaceChildren(...sterren, vlak, ...(maantje ? [maantje] : []));

  // bewolking: een staaf per uur, hoe hoger hoe meer wolken
  const uren = (staat.weer?.uren || []).filter(u => u.t > van - UUR / 2 && u.t < tot - UUR / 2);
  $('#band-wolken').hidden = !uren.length;
  $('#band-wolken').replaceChildren(
    el('small', {}, 'Bewolking in %'),
    ...uren.map(u => {
      const staaf = el('i');
      staaf.style.height = u.wolk + '%';
      return op(
        'div',
        'band-staaf k' + u.staat,
        deel(u.t) * 100,
        { width: (UUR / (tot - van)) * 100 + '%' },
        el('span', {}, u.regen ? icoon('regen') : '', staaf, el('b', {}, String(Math.round(u.wolk)))),
      );
    }),
  );

  const goed = weer?.kan ? weer : null;
  const klasse = goed && 'k' + goed.kan;
  const nu = Date.now();
  $('#band-merk').replaceChildren(
    ...(goed
      ? [op('i', 'band-tint ' + klasse, procent(goed.van), { width: breedte(goed.van, goed.tot) })]
      : []),
    ...(nu > van && nu < tot
      ? [
          op('i', 'band-nu', procent(nu)),
          op('b', 'band-nu-label' + (procent(nu) > 85 ? ' links' : ''), procent(nu), {}, 'nu'),
        ]
      : []),
  );
  $('#band-goed').hidden = !goed;
  $('#band-goed').replaceChildren(
    ...(goed
      ? [
          op('i', klasse, procent(goed.van), { width: breedte(goed.van, goed.tot) }),
          op('b', klasse, (procent(goed.van) + procent(goed.tot)) / 2, {}, 'beste uren'),
        ]
      : []),
  );
  $('#band-plan').hidden = !planning.length;
  $('#band-plan').replaceChildren(
    ...planning.map((x, i) =>
      op('span', '', procent(x.van), { width: breedte(x.van, x.tot) }, String(i + 1)),
    ),
  );

  const eerste = new Date(van);
  eerste.setHours(eerste.getHours() + 1, 0, 0, 0);
  const stap = tot - van > 9 * UUR ? 2 : 1;
  const labels = [];
  for (let t = +eerste; t < tot - UUR / 3; t += UUR) {
    const u = new Date(t).getHours();
    if (u % stap === 0 && procent(t) > 2) {
      const label = el('span', {}, String(u));
      label.style.left = procent(t) + '%';
      labels.push(label);
    }
  }
  $('#band-uren').replaceChildren(...labels);

  const wolken = uren
    .map(
      u =>
        `${uurTekst(u.t)} ${Math.round(u.wolk)}% ${STAND[u.staat]}${['', ', kans op regen', ', regen'][u.regen]}`,
    )
    .join(', ');
  $('#band').setAttribute(
    'aria-label',
    `Nacht van ${uurTekst(van)} tot ${uurTekst(tot)}. ` +
      (periode ? `Donker van ${uurTekst(periode.van)} tot ${uurTekst(periode.tot)}. ` : '') +
      (wolken && `Bewolking: ${wolken}.`),
  );
}
