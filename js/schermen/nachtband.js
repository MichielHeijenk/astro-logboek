// De nacht in één beeld: van zonsondergang tot zonsopkomst, met schemering, bewolking, maan en planning.

import { $, el, svg } from '../basis/dom.js';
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

  const vlak = svg('svg', { viewBox: `0 0 ${B} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const maanLijn = tijden
    .map(t => ({ t, h: hoogte(maan(t), t, staat.plek) }))
    .filter(({ h }) => h > 0)
    .map(({ t, h }) => ({ t, x: deel(t) * B, y: H - (h / 75) * H }));
  if (maanLijn.length > 1) {
    vlak.append(svg('path', { d: pad(maanLijn.map(p => [p.x, p.y])), class: 'band-maan' }));
  }
  const uren = (staat.weer?.uren || []).filter(u => u.t > van - UUR && u.t < tot);
  if (uren.length > 1) {
    // bewolking hangt als een gordijn voor de lucht: hoe voller, hoe minder je ziet
    const punten = uren.map(u => [deel(u.t + UUR / 2) * B, (u.wolk / 100) * H]);
    const rand = [[punten[0][0] - B, punten[0][1]], ...punten, [punten.at(-1)[0] + B, punten.at(-1)[1]]];
    const bochten = rand.slice(1).map(([x, y], i) => {
      const midden = ((rand[i][0] + x) / 2).toFixed(1);
      return `C${midden} ${rand[i][1].toFixed(1)} ${midden} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    const d = `M${rand[0][0]} ${rand[0][1]}${bochten.join('')}L${rand.at(-1)[0]} -5L${rand[0][0]} -5Z`;
    vlak.append(svg('path', { d, class: 'band-wolk' }));
  }

  const op = (klasse, links, extra = {}) => {
    const e = el('i', { class: klasse });
    e.style.left = links + '%';
    Object.assign(e.style, extra);
    return e;
  };
  const sterren = STERREN.filter(([x]) => {
    const t = van + (x / 100) * (tot - van);
    return hoogte(zon(t), t, staat.plek) < -9;
  }).map(([x, y, r]) => op('band-ster', x, { top: y + '%', width: r + 'px', height: r + 'px' }));
  const nu = Date.now();
  lucht.replaceChildren(...sterren, vlak, ...(nu > van && nu < tot ? [op('band-nu', procent(nu))] : []));

  const goed = weer?.kan ? weer : null;
  $('#band-goed').replaceChildren(
    ...(goed
      ? [op('k' + goed.kan, procent(goed.van), { width: procent(goed.tot) - procent(goed.van) + '%' })]
      : []),
  );
  $('#band-plan').replaceChildren(
    ...planning.map((x, i) => {
      const blok = el('span', {}, String(i + 1));
      blok.style.left = procent(x.van) + '%';
      blok.style.width = procent(x.tot) - procent(x.van) + '%';
      return blok;
    }),
  );
  $('#band-plan').hidden = !planning.length;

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

  const wolken = uren.map(u => `${uurTekst(u.t)} ${Math.round(u.wolk)}%`).join(', ');
  $('#band').setAttribute(
    'aria-label',
    `Nacht van ${uurTekst(van)} tot ${uurTekst(tot)}. ` +
      (periode ? `Donker van ${uurTekst(periode.van)} tot ${uurTekst(periode.tot)}. ` : '') +
      (wolken && `Bewolking: ${wolken}.`),
  );
}
