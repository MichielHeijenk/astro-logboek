// TIFF zoals Siril en GraXpert die maken: 8 of 16 bit, of 32 bit kommagetallen; ongecomprimeerd of Deflate.

const TAG = {
  breedte: 256,
  hoogte: 257,
  bits: 258,
  compressie: 259,
  kleurmodel: 262,
  stroken: 273,
  kanalen: 277,
  rijenPerStrook: 278,
  strookBytes: 279,
  indeling: 284,
  voorspeller: 317,
  tegels: 322,
  getalsoort: 339,
};
const DEFLATE = [8, 32946];
const LITTLE_ENDIAN = 0x4949;
const BIG_ENDIAN = 0x4d4d;

function leesTags(data, le) {
  const u16 = o => data.getUint16(o, le);
  const u32 = o => data.getUint32(o, le);
  const lezers = { 1: [1, o => data.getUint8(o)], 3: [2, u16], 4: [4, u32] };
  const tags = {};
  const begin = u32(4);
  for (let i = 0, n = u16(begin); i < n; i++) {
    const o = begin + 2 + i * 12;
    const aantal = u32(o + 4);
    const [bytes, lees] = lezers[u16(o + 2)] || [];
    if (!lees || aantal > 1e6) continue;
    const plaats = bytes * aantal <= 4 ? o + 8 : u32(o + 8);
    tags[u16(o)] = Array.from({ length: aantal }, (_, k) => lees(plaats + bytes * k));
  }
  return tags;
}

const pakUit = blok =>
  new Response(new Blob([blok]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();

export async function tiffBeeld(bestand) {
  const buffer = await bestand.arrayBuffer();
  const data = new DataView(buffer);
  const volgorde = buffer.byteLength > 8 ? data.getUint16(0) : 0;
  const le = volgorde === LITTLE_ENDIAN;
  if (!(le || volgorde === BIG_ENDIAN) || data.getUint16(2, le) !== 42) {
    throw Error('dit is geen TIFF die ik kan lezen');
  }
  const tags = leesTags(data, le);
  const waarde = (tag, standaard) => tags[tag]?.[0] ?? standaard;

  const w = waarde(TAG.breedte);
  const h = waarde(TAG.hoogte);
  const bits = waarde(TAG.bits, 8);
  const compressie = waarde(TAG.compressie, 1);
  const kanalen = waarde(TAG.kanalen, 1);
  const rijen = Math.min(h, waarde(TAG.rijenPerStrook, h));
  const losseVlakken = waarde(TAG.indeling, 1) === 2;
  const voorspeller = waarde(TAG.voorspeller, 1);
  const kommagetal = waarde(TAG.getalsoort, 1) === 3;
  const omgekeerd = waarde(TAG.kleurmodel) === 0;
  const stroken = tags[TAG.stroken];
  const strookBytes = tags[TAG.strookBytes];

  const leesbaar =
    w &&
    h &&
    w * h <= 6e7 &&
    stroken &&
    strookBytes &&
    !tags[TAG.tegels] &&
    (compressie === 1 || DEFLATE.includes(compressie)) &&
    (bits === 8 || bits === 16 || (bits === 32 && kommagetal)) &&
    (voorspeller === 1 || (voorspeller === 2 && bits < 32));
  if (!leesbaar) throw Error('deze TIFF-variant wordt niet ondersteund, bewaar de foto als JPG of PNG');

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const uit = g.createImageData(w, h);
  uit.data.fill(255);

  const perPixel = losseVlakken ? 1 : kanalen;
  const strokenPerVlak = Math.ceil(h / rijen);
  const bytes = bits / 8;
  const grootste = bits === 8 ? 255 : 65535;
  for (let s = 0; s < stroken.length; s++) {
    const vlak = losseVlakken ? Math.floor(s / strokenPerVlak) : 0;
    if (vlak > 2) break;
    const ruw = buffer.slice(stroken[s], stroken[s] + strookBytes[s]);
    const strook = new DataView(compressie === 1 ? ruw : await pakUit(ruw));
    const eersteRij = (losseVlakken ? s % strokenPerVlak : s) * rijen;
    for (let y = eersteRij; y < Math.min(h, eersteRij + rijen); y++) {
      const vorige = new Array(perPixel).fill(0);
      for (let x = 0; x < w; x++) {
        for (let k = 0; k < perPixel; k++) {
          const plaats = (((y - eersteRij) * w + x) * perPixel + k) * bytes;
          if (plaats + bytes > strook.byteLength) break;
          let v =
            bits === 8
              ? strook.getUint8(plaats)
              : bits === 16
                ? strook.getUint16(plaats, le)
                : strook.getFloat32(plaats, le) * 255;
          if (voorspeller === 2) v = vorige[k] = (vorige[k] + v) & grootste;
          if (bits === 16) v /= 257;
          if (omgekeerd) v = 255 - v;
          const naar = (y * w + x) * 4;
          const kanaal = k + vlak;
          if (kanalen >= 3) {
            if (kanaal < 3) uit.data[naar + kanaal] = v;
          } else if (kanaal === 0) uit.data.fill(v, naar, naar + 3);
        }
      }
    }
  }
  g.putImageData(uit, 0, 0);
  return canvas;
}
