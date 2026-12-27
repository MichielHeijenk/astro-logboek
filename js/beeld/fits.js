// FITS lezen: de header, en de pixels als beeld.

const BLOK = 2880;
const MEESTE_BLOKKEN = 60;

function leesWaarde(tekst) {
  const aangehaald = tekst.match(/^\s*'((?:[^']|'')*)'/);
  if (aangehaald) return aangehaald[1].replace(/''/g, "'").trim();
  const v = tekst.split('/')[0].trim();
  if (v === 'T' || v === 'F') return v === 'T';
  const getal = v.replace(/D/i, 'E');
  return v !== '' && !isNaN(getal) ? +getal : v;
}

/** Header als { sleutel: waarde }. _data is de plaats waar de pixels beginnen. */
export async function leesHeader(bestand) {
  const header = {};
  for (let plaats = 0; plaats < Math.min(bestand.size, BLOK * MEESTE_BLOKKEN); plaats += BLOK) {
    const blok = new TextDecoder('latin1').decode(await bestand.slice(plaats, plaats + BLOK).arrayBuffer());
    if (plaats === 0 && !blok.startsWith('SIMPLE')) throw Error('dit is geen geldig FITS-bestand');
    for (let i = 0; i < BLOK; i += 80) {
      const sleutel = blok.slice(i, i + 8).trim();
      if (sleutel === 'END') return { ...header, _data: plaats + BLOK };
      if (blok[i + 8] === '=' && !(sleutel in header))
        header[sleutel] = leesWaarde(blok.slice(i + 10, i + 80));
    }
  }
  throw Error('de header van dit bestand is niet compleet');
}

/**
 * Maakt een donkere opname zichtbaar, zoals Siril en PixInsight dat doen:
 * zwartpunt en helderheid volgen uit de mediaan en de spreiding (MAD) van het kanaal.
 */
function autoStretch(kanaal, schaal) {
  const stap = Math.max(1, Math.floor(kanaal.length / 50_000));
  const steekproef = [];
  for (let i = 0; i < kanaal.length; i += stap) if (isFinite(kanaal[i])) steekproef.push(kanaal[i] / schaal);
  const midden = lijst => lijst.sort((a, b) => a - b)[lijst.length >> 1];
  const mediaan = midden(steekproef) || 0;
  const spreiding = midden(steekproef.map(x => Math.abs(x - mediaan))) * 1.4826 || 1e-4;
  const zwart = Math.max(0, mediaan - 2.8 * spreiding);
  const m = Math.min(1, Math.max(1e-6, (mediaan - zwart) / (1 - zwart)));
  const doel = 0.18;
  const mt = ((doel - 1) * m) / ((2 * doel - 1) * m - doel);
  return v => {
    const x = Math.min(1, Math.max(0, (v / schaal - zwart) / (1 - zwart)));
    return (255 * (mt - 1) * x) / ((2 * mt - 1) * x - mt);
  };
}

const LEZERS = {
  8: (d, i) => d.getUint8(i),
  16: (d, i) => d.getInt16(i * 2),
  32: (d, i) => d.getInt32(i * 4),
  '-32': (d, i) => d.getFloat32(i * 4),
  '-64': (d, i) => d.getFloat64(i * 8),
};

/** Kleurensensor zonder bewerking: elk blokje van 2 x 2 pixels wordt één kleurenpixel. */
function uitBayer(vlak, breedte, hoogte, patroon) {
  const w = breedte >> 1;
  const h = hoogte >> 1;
  const kanalen = [0, 1, 2].map(() => new Float32Array(w * h));
  const kleuren = [...patroon].map(letter => 'RGB'.indexOf(letter));
  const aantal = [0, 1, 2].map(k => kleuren.filter(x => x === k).length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = 0; k < 4; k++) {
        const kleur = kleuren[k];
        kanalen[kleur][y * w + x] += vlak[(2 * y + (k >> 1)) * breedte + 2 * x + (k & 1)] / aantal[kleur];
      }
    }
  }
  return { kanalen, w, h };
}

/** Pixels als canvas, of null als er geen leesbaar beeld in zit. recht: zonder stretch, voor een bewerkte foto. */
export async function fitsBeeld(bestand, header, recht = false) {
  const { NAXIS1: breedte, NAXIS2: hoogte, BITPIX: bits } = header;
  const lees = LEZERS[bits];
  const lagen = header.NAXIS > 2 ? header.NAXIS3 : 1;
  if (!breedte || !hoogte || breedte * hoogte > 4e7 || !lees) return null;
  const pixels = breedte * hoogte;
  const bytes = pixels * lagen * (Math.abs(bits) / 8);
  const buffer = await bestand.slice(header._data, header._data + bytes).arrayBuffer();
  if (buffer.byteLength < bytes) return null;

  const data = new DataView(buffer);
  const nul = header.BZERO || 0;
  const factor = header.BSCALE || 1;
  const laag = nr =>
    Float32Array.from({ length: pixels }, (_, i) => lees(data, nr * pixels + i) * factor + nul);
  let beeld;
  const patroon = String(header.BAYERPAT || '').trim();
  if (lagen >= 3) beeld = { kanalen: [laag(0), laag(1), laag(2)], w: breedte, h: hoogte };
  else if (/^[RGB]{4}$/.test(patroon)) beeld = uitBayer(laag(0), breedte, hoogte, patroon);
  else {
    const grijs = laag(0);
    beeld = { kanalen: [grijs, grijs, grijs], w: breedte, h: hoogte };
  }

  const { kanalen, w, h } = beeld;
  let hoogste = 0;
  for (let i = 0; i < kanalen[0].length; i += 7) {
    hoogste = Math.max(hoogste, kanalen[0][i], kanalen[1][i], kanalen[2][i]);
  }
  const schaal =
    hoogste <= 1.5 ? Math.max(1, hoogste) : hoogste <= 255 && bits === 8 ? 255 : Math.max(65535, hoogste);
  const omzetten = kanalen.map(k => (recht ? v => (255 * v) / schaal : autoStretch(k, schaal)));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const uit = g.createImageData(w, h);
  // FITS begint standaard linksonder
  const omgekeerd = !/TOP/i.test(header.ROWORDER || '');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const van = (omgekeerd ? h - 1 - y : y) * w + x;
      const naar = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) uit.data[naar + k] = omzetten[k](kanalen[k][van]);
      uit.data[naar + 3] = 255;
    }
  }
  g.putImageData(uit, 0, 0);
  return canvas;
}
