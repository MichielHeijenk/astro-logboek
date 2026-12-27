// Nieuwe versies van de app. De service worker zet een nieuwe versie klaar; hier wordt hij in gebruik genomen.

import { toast } from './basis/dom.js';

const CONTROLEER = 3_600_000;

export async function startUpdates() {
  if (!('serviceWorker' in navigator)) return;
  let bezigGeweest = false;
  let herladen = false;
  for (const soort of ['pointerdown', 'keydown']) {
    addEventListener(soort, () => (bezigGeweest = true), { once: true, capture: true });
  }

  const neemInGebruik = werker => {
    herladen = true;
    werker.postMessage('activeer');
  };
  /** Net geopend: meteen de nieuwe versie. Is er al iets gedaan, dan mag het werk niet verdwijnen. */
  const biedAan = werker => {
    if (!navigator.serviceWorker.controller) return; // eerste bezoek
    if (!bezigGeweest) return neemInGebruik(werker);
    toast('Er is een nieuwe versie van de app', {
      knop: 'Herladen',
      actie: () => neemInGebruik(werker),
      blijf: true,
    });
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!herladen) return;
    herladen = false;
    location.reload();
  });

  try {
    const registratie = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    if (registratie.waiting) biedAan(registratie.waiting);
    registratie.addEventListener('updatefound', () => {
      const nieuw = registratie.installing;
      nieuw.addEventListener('statechange', () => nieuw.state === 'installed' && biedAan(nieuw));
    });
    let laatste = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - laatste < CONTROLEER) return;
      laatste = Date.now();
      registratie.update().catch(() => {});
    });
  } catch (e) {
    console.warn('De app is niet zonder internet beschikbaar:', e);
  }
}
