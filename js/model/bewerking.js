// Een bewerkte foto aan een opname koppelen. Het origineel en eerdere bewerkingen blijven bewaard.

import { bewaar, bewaarFoto, wisFotos, wisFotosLater } from '../opslag/opslag.js';
import { meldFout, toast } from '../basis/dom.js';

/**
 * Zet een bewerkte foto op een opname, zonder hem al te bewaren.
 * hoe: 'beide' houdt de vorige bewerking als eerdere versie, 'vervang' niet.
 * @returns nieuw: het aangepaste record; weg: foto's die vervallen
 */
export async function metBewerking(opname, fotopaar, hoe = 'beide') {
  const foto = await bewaarFoto(fotopaar.groot);
  const thumb = await bewaarFoto(fotopaar.klein);
  const nieuw = { ...opname, foto, thumb, bewerkt: true };
  if (!opname.bewerkt) {
    return { nieuw: { ...nieuw, ruw: opname.foto ?? null, ruwThumb: opname.thumb ?? null }, weg: [] };
  }
  if (hoe === 'vervang') return { nieuw, weg: [opname.foto, opname.thumb] };
  const vorige = { foto: opname.foto, thumb: opname.thumb, op: Date.now() };
  return { nieuw: { ...nieuw, versies: [vorige, ...(opname.versies || [])] }, weg: [] };
}

export async function koppelBewerking(opname, fotopaar, hoe) {
  const { nieuw, weg } = await metBewerking(opname, fotopaar, hoe);
  await bewaar('opnames/' + opname.id, nieuw);
  return { oud: opname, nieuw, weg };
}

/** Meldt gekoppelde foto's, met de mogelijkheid om terug te gaan. Pas daarna verdwijnt een vervangen foto echt. */
export function meldBewerkingen(tekst, koppelingen) {
  const vervallen = wisFotosLater(koppelingen.flatMap(k => k.weg));
  toast(tekst, {
    afloop: vervallen.nu,
    async actie() {
      vervallen.annuleer();
      try {
        // achterstevoren, zodat bij twee foto's voor één opname de oudste stand overblijft
        for (const { oud } of [...koppelingen].reverse()) await bewaar('opnames/' + oud.id, oud);
        await wisFotos(koppelingen.flatMap(k => [k.nieuw.foto, k.nieuw.thumb]));
      } catch (e) {
        meldFout(e);
      }
    },
  });
}
