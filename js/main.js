// Start de app: schermen, navigatie, opslag en verversen.

import { $, melding, startVensters } from './basis/dom.js';
import { staat, teken, volgOpslag } from './model/staat.js';
import { startOpslag, vergeetMislukteFotos } from './opslag/opslag.js';
import { houdWeerActueel } from './plan/nachten.js';
import { startUpdates } from './updates.js';
import './schermen/kaart.js';
import './schermen/nachtplan.js';
import './schermen/logboek.js';
import './schermen/voortgang.js';
import './schermen/object.js';
import './schermen/fotoviewer.js';
import './schermen/doel.js';
import './schermen/formulier.js';
import './schermen/toevoegen.js';
import { toonSyncStatus } from './schermen/beheer.js';

const SCHERMEN = ['hemelkaart', 'nachtplan', 'logboek', 'voortgang', 'beheer'];
const VERVERS = 5 * 60_000;

function route() {
  const vorige = staat.scherm;
  const gevraagd = location.hash.slice(1);
  staat.scherm = SCHERMEN.includes(gevraagd) ? gevraagd : SCHERMEN[0];
  for (const scherm of SCHERMEN) $('#v-' + scherm).hidden = scherm !== staat.scherm;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + staat.scherm) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  teken();
  if (vorige !== staat.scherm) scrollTo(0, 0);
}

/** Houdt tijden, avond en weer actueel, ook als de app dagenlang openstaat. */
function ververs() {
  if (document.hidden) return;
  houdWeerActueel();
  teken();
}

history.scrollRestoration = 'manual';
startVensters();
addEventListener('hashchange', route);
route();

volgOpslag(fout => {
  console.warn(fout);
  melding('Het logboek kon niet worden geladen. Herlaad de pagina om het opnieuw te proberen.');
  houdWeerActueel();
});
startOpslag(toonSyncStatus).catch(fout => {
  console.warn(fout);
  melding(
    'Opslaan werkt niet in dit venster. In een privévenster of met een volle schijf kan de browser niets bewaren.',
  );
});

setInterval(ververs, VERVERS);
document.addEventListener('visibilitychange', ververs);
addEventListener('online', () => {
  vergeetMislukteFotos();
  ververs();
});
startUpdates();
