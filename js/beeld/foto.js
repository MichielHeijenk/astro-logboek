// Foto's openen, verkleinen en omzetten.

import { fitsBeeld, leesHeader } from './fits.js';
import { tiffBeeld } from './tiff.js';

export const isFits = bestand => /\.(fits?|fts)$/i.test(bestand.name);
export const isFoto = bestand =>
  /\.(jpe?g|png|webp|tiff?)$/i.test(bestand.name) && !/_thn\./i.test(bestand.name);

/** Opent een (bewerkte) foto zoals hij is, zonder extra stretch. */
export async function leesFoto(bestand) {
  if (/\.tiff?$/i.test(bestand.name)) return tiffBeeld(bestand);
  if (isFits(bestand)) {
    const beeld = await fitsBeeld(bestand, await leesHeader(bestand), true);
    if (!beeld) throw Error('dit FITS-bestand bevat geen leesbaar beeld');
    return beeld;
  }
  try {
    return await createImageBitmap(bestand);
  } catch {
    throw Error('dit fototype kan niet worden gelezen, gebruik JPG, PNG of TIFF');
  }
}

function naarJpeg(beeld, grootste, vierkant) {
  const { width: w, height: h } = beeld;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  if (vierkant) {
    const kort = Math.min(w, h);
    canvas.width = canvas.height = grootste;
    g.imageSmoothingQuality = 'high';
    g.drawImage(beeld, (w - kort) / 2, (h - kort) / 2, kort, kort, 0, 0, grootste, grootste);
  } else {
    const factor = Math.min(1, grootste / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * factor));
    canvas.height = Math.max(1, Math.round(h * factor));
    g.imageSmoothingQuality = 'high';
    g.drawImage(beeld, 0, 0, canvas.width, canvas.height);
  }
  return new Promise((klaar, mislukt) =>
    canvas.toBlob(
      b => (b ? klaar(b) : mislukt(Error('de foto kon niet worden omgezet'))),
      'image/jpeg',
      0.88,
    ),
  );
}

/** Foto op leesformaat en een vierkante miniatuur. */
export const maakFotopaar = async beeld => ({
  groot: await naarJpeg(beeld, 2400, false),
  klein: await naarJpeg(beeld, 360, true),
});

/** Zet een fotopaar op zijn kop; sommige programma's bewaren FITS-rijen andersom. */
export async function spiegel(foto) {
  const beeld = await createImageBitmap(foto);
  const canvas = document.createElement('canvas');
  canvas.width = beeld.width;
  canvas.height = beeld.height;
  const g = canvas.getContext('2d');
  g.translate(0, beeld.height);
  g.scale(1, -1);
  g.drawImage(beeld, 0, 0);
  return maakFotopaar(canvas);
}

export const naarDataUrl = foto =>
  new Promise((klaar, mislukt) => {
    const lezer = new FileReader();
    lezer.onload = () => klaar(lezer.result);
    lezer.onerror = () => mislukt(Error('de foto is niet leesbaar'));
    lezer.readAsDataURL(foto);
  });

/** Foto uit een reservekopie, of null als het geen afbeelding is. */
export function vanDataUrl(tekst) {
  const m = typeof tekst === 'string' && tekst.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
  if (!m) return null;
  try {
    return new Blob([Uint8Array.from(atob(tekst.slice(m[0].length)), c => c.charCodeAt(0))], { type: m[1] });
  } catch {
    return null;
  }
}
