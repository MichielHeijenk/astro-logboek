// Tekent de hemelkaart op een canvas. Alleen tekenen: bediening staat in kaart.js.

import { STERRENBEELDEN } from '../hemel/catalogus.js';
import {
  asin,
  atan2,
  cos,
  hoogte,
  maan,
  mod,
  obstakelHoogte,
  RAD,
  sin,
  sterrentijd,
  vanHorizon,
} from '../hemel/sterrenkunde.js';

const LAAGSTE_DEC = -38; // rand van de kaart
const RAND = 0.97;
const LETTERS = 'Jost, sans-serif';
const KLEUR = {
  hemelOnder: '#0e1745',
  hemelBoven: '#2f43ad',
  obstakel: '#18256a',
  lijn: 'rgba(179,189,232,.12)',
  beeldlijn: 'rgba(179,195,255,.5)',
  beeldnaam: 'rgba(200,210,255,.85)',
  melkweg: 'rgba(160,180,255,.13)',
  ster: '#f6f7ff',
  object: '#c3ccf5',
  accent: '#ffe07a',
  open: '#8fb0ff',
  maanDonker: '#4a5698',
  maanLicht: '#fff6cf',
};

/** Vier lijnen rond de Melkweg: buitenste band (0, 1) en binnenste (2, 3). */
const MELKWEG = [9, -9, 5, -5].map(b =>
  Array.from({ length: 73 }, (_, i) => {
    const l = 122.93 - i * 5;
    return {
      dec: asin(sin(b) * sin(27.13) + cos(b) * cos(27.13) * cos(l)),
      ra: mod(192.86 + atan2(cos(b) * sin(l), sin(b) * cos(27.13) - cos(b) * sin(27.13) * cos(l)), 360),
    };
  }),
);

const straal = dec => (90 - dec) / (90 - LAAGSTE_DEC);
/** Plaats op de kaart ten opzichte van het midden, zonder zoom. */
export function projecteer({ ra, dec }, t, plek, maat) {
  const r = (straal(dec) * maat * RAND) / 2;
  const hoek = (ra - sterrentijd(t, plek.lon) + 90) * RAD;
  return [r * Math.cos(hoek), r * Math.sin(hoek)];
}

/**
 * @param canvas
 * @param vlak { zoom, x, y }
 * @param inhoud { t, plek, vastgelegd: [{ object, naam, foto }], open: [{ object, naam, opLijst }], metNamen }
 * @returns punten waarop geklikt kan worden: [{ id, x, y, r, tekst, foto }]
 */
export function tekenKaart(canvas, vlak, { t, plek, vastgelegd, open, metNamen }) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (!w) return [];
  const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
  if (canvas.width !== pw || canvas.height !== ph) Object.assign(canvas, { width: pw, height: ph });

  const g = canvas.getContext('2d');
  const { zoom } = vlak;
  const maat = Math.min(w, h);
  const R = (maat / 2) * RAND * zoom;
  const lst = sterrentijd(t, plek.lon);
  const punt = o => projecteer(o, t, plek, maat).map(v => v * zoom);
  const lijn = punten => punten.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  const cirkel = (p, r) => {
    g.beginPath();
    g.arc(...p, r, 0, 2 * Math.PI);
  };

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.roundRect(0, 0, w, h, 12);
  g.clip();
  g.translate(w / 2 + vlak.x, h / 2 + vlak.y);

  g.save();
  cirkel([0, 0], R);
  g.fillStyle = KLEUR.hemelOnder;
  g.fill();
  g.clip();
  const horizon = tekenHorizon();
  tekenMelkweg();
  tekenSterrenbeelden();
  const punten = [tekenMaan()];
  tekenObjecten(punten);
  g.beginPath();
  lijn(horizon);
  g.closePath();
  g.strokeStyle = KLEUR.ster;
  g.lineWidth = 2;
  g.stroke();
  g.restore();
  tekenWindstreken(horizon);
  g.restore();
  return punten;

  function tekenHorizon() {
    const rand = hoogteBij =>
      Array.from({ length: 120 }, (_, i) => {
        const { dec, uurhoek } = vanHorizon(i * 3, hoogteBij(i * 3), plek.lat);
        return punt({ ra: lst - uurhoek, dec: Math.max(dec, LAAGSTE_DEC - 12) });
      });
    const vlakke = rand(() => 0);
    g.beginPath();
    lijn(vlakke);
    g.closePath();
    g.fillStyle = KLEUR.hemelBoven;
    g.fill();
    if (plek.horizon) {
      // het deel tussen de vlakke horizon en de bovenkant van daken en bomen
      g.beginPath();
      for (const p of [vlakke, rand(az => obstakelHoogte(az, plek.horizon))]) {
        lijn(p);
        g.closePath();
      }
      g.fillStyle = KLEUR.obstakel;
      g.fill('evenodd');
    }
    return vlakke;
  }

  function tekenMelkweg() {
    g.fillStyle = KLEUR.melkweg;
    for (const [a, b] of [
      [0, 1],
      [2, 3],
    ]) {
      g.beginPath();
      lijn([...MELKWEG[a], ...MELKWEG[b].toReversed()].map(punt));
      g.fill();
    }
    g.strokeStyle = KLEUR.lijn;
    g.lineWidth = 1;
    for (const dec of [60, 30, 0]) {
      cirkel([0, 0], straal(dec) * R);
      g.stroke();
    }
  }

  function tekenSterrenbeelden() {
    g.strokeStyle = KLEUR.beeldlijn;
    g.lineWidth = 1;
    g.beginPath();
    for (const beeld of STERRENBEELDEN) {
      for (const reeks of beeld.l) lijn([...reeks].map(letter => punt(beeld.p[letter])));
    }
    g.stroke();
    g.fillStyle = KLEUR.ster;
    const factor = 0.85 * 0.8 * Math.min(1.8, 0.75 + maat / 2600) * Math.sqrt(zoom);
    for (const beeld of STERRENBEELDEN) {
      for (const ster of Object.values(beeld.p)) {
        cirkel(punt(ster), Math.max(0.94, 4.9 - ster.mag) * factor);
        g.fill();
      }
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!metNamen) return;
    g.font = `500 ${Math.min(17, 12 + zoom * 1.4)}px ${LETTERS}`;
    g.fillStyle = KLEUR.beeldnaam;
    for (const beeld of STERRENBEELDEN) {
      const sterren = Object.values(beeld.p);
      const klein = sterren.length < (maat < 520 ? 7 : 5);
      if (zoom < 1.6 && (klein || hoogte(sterren[0], t, plek) < 5)) continue;
      const plaatsen = sterren.map(punt);
      const midden = i => plaatsen.reduce((som, p) => som + p[i], 0) / plaatsen.length;
      g.fillText(beeld.naam, midden(0), midden(1) + (sterren.length < 3 ? 16 : 0));
    }
  }

  function tekenMaan() {
    const m = maan(t);
    const p = punt(m);
    const r = 9 * Math.sqrt(zoom);
    cirkel(p, r);
    g.fillStyle = KLEUR.maanDonker;
    g.fill();
    g.beginPath();
    g.arc(...p, r, -Math.PI / 2, Math.PI / 2, !m.wassend);
    g.ellipse(
      ...p,
      r * Math.abs(1 - 2 * m.licht),
      r,
      0,
      Math.PI / 2,
      -Math.PI / 2,
      m.licht > 0.5 !== m.wassend,
    );
    g.fillStyle = KLEUR.maanLicht;
    g.fill();
    return { id: 'maan', x: p[0], y: p[1], r, tekst: `Maan, ${Math.round(m.licht * 100)}% verlicht` };
  }

  function tekenObjecten(uit) {
    const bezet = [];
    /** Schrijft een naam, behalve als hij over iets anders heen zou vallen. */
    const schrijf = (tekst, x, y, kleur) => {
      const b = g.measureText(tekst).width / 2 + 3;
      const vak = [x - b, y - 9, x + b, y + 9];
      if (bezet.some(v => vak[0] < v[2] && vak[2] > v[0] && vak[1] < v[3] && vak[3] > v[1])) return;
      bezet.push(vak);
      g.fillStyle = kleur;
      g.fillText(tekst, x, y);
    };

    const namen = [];
    g.lineWidth = 2;
    for (const { object, naam, opLijst } of open) {
      // wat onder is, staat alleen in beeld als je inzoomt: dat houdt de kaart rustig
      const onder = hoogte(object, t, plek) < 0;
      if (onder && !opLijst && zoom < 1.6) continue;
      const p = punt(object);
      const r = (opLijst ? 5 : 2) * Math.sqrt(zoom);
      g.globalAlpha = onder ? 0.35 : opLijst ? 1 : 0.75;
      cirkel(p, r);
      if (opLijst) {
        g.strokeStyle = KLEUR.accent;
        g.stroke();
      } else {
        g.fillStyle = KLEUR.open;
        g.fill();
      }
      uit.push({ id: object.id, x: p[0], y: p[1], r, tekst: naam });
      if (zoom >= 3 && !onder) namen.push([object.id, p[0], p[1] + r + 10]);
    }
    g.globalAlpha = 1;

    g.font = `600 ${zoom > 2 ? 15 : 14}px ${LETTERS}`;
    const r = Math.min(46, 13 * zoom ** 0.75);
    for (const { object, naam, foto } of vastgelegd) {
      const p = punt(object);
      const [x, y] = p;
      cirkel(p, r);
      g.fillStyle = KLEUR.accent;
      g.fill();
      if (foto) {
        const kort = Math.min(foto.naturalWidth, foto.naturalHeight);
        g.save();
        cirkel(p, r - 2);
        g.clip();
        g.drawImage(
          foto,
          (foto.naturalWidth - kort) / 2,
          (foto.naturalHeight - kort) / 2,
          kort,
          kort,
          x - r,
          y - r,
          2 * r,
          2 * r,
        );
        g.restore();
      }
      schrijf(object.id, x, y + r + 10, '#fff');
      bezet.push([x - r, y - r, x + r, y + r]);
      uit.push({ id: object.id, x, y, r, foto: true, tekst: naam });
    }
    g.font = '13px ' + LETTERS;
    for (const naam of namen) schrijf(...naam, KLEUR.object);
  }

  function tekenWindstreken(rand) {
    g.font = '600 15px ' + LETTERS;
    g.fillStyle = KLEUR.ster;
    for (const [i, naam] of ['N', 'O', 'Z', 'W'].entries()) {
      const [x, y] = rand[i * 30];
      const naarBinnen = 16 / (Math.hypot(x, y) || 1);
      g.fillText(naam, x - x * naarBinnen, y - y * naarBinnen);
    }
  }
}
