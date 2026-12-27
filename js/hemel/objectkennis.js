// Kennis per object die niet uit de catalogus volgt.

/** Schijnbare afmeting in boogminuten, als "lengte x breedte". */
const MAAT = {};
`6x4 12.9 16.2 26.3 17.4 25 80 90x40 9.3 15.1 14 14.5 16.6 11.7 12.3 35x28 20x15 9 13.5 28 13 24 27 90 40 15 8x5.7 11.2 7 11 178x63 8x6 73x45 35 28 12 24 21 32 .8 38 85x60 20x15 95 110 27 30 54 9x7.5 16 11x7 13 12.6 9.1 19 7.1 1.4x1 5.5x4.5 5x3.5 7x6 6x5.5 14.1 10x6 9.3x5.4 8x1.5 8x2.5 30 12 7.1 7.8 7.2 5.9 2.8 10.2x9.5 6 2.7x1.8 7x6 8x6 8.7 8.9 21x10 9x4 11x10 5 7.1x5.2 7.5x5.5 7 7x4 4 9.5x4.5 5.4x4.4 11.2 22 7x3 4.4x3.3 6x4 3.4x3.3 9.5x3.2 5.4x4.8 7x6 22 5.2x2.3 6 9x4 2 19x8 10 8x1 7x4 17x10`
  .split(' ')
  .forEach((s, i) => (MAAT['M' + (i + 1)] = s));
Object.assign(MAAT, {
  NGC7000: '120x100',
  IC5070: '60x50',
  NGC6960: '70x6',
  NGC6992: '60x8',
  NGC6888: '18x12',
  IC5146: '12',
  IC1396: '170x140',
  NGC7380: '25',
  NGC7023: '18',
  NGC6946: '11',
  NGC7635: '15x8',
  NGC281: '35x30',
  NGC457: '13',
  NGC7789: '16',
  IC1805: '150',
  IC1848: '100x60',
  NGC869: '60x30',
  NGC1499: '145x40',
  NGC891: '13.5x2.5',
  NGC7331: '10.5x3.7',
  IC405: '37x19',
  IC410: '40x30',
  IC443: '50x40',
  NGC2392: '.8',
  IC434: '60x30',
  NGC2024: '30',
  NGC2237: '80x60',
  NGC2264: '60x30',
  NGC2359: '22x15',
  NGC2903: '12.6x6',
  NGC3628: '14.8x3.6',
  NGC4565: '15.9x1.9',
  NGC4631: '15.5x2.7',
  NGC6543: '.4',
  NGC7293: '25',
  NGC253: '27.5x6.8',
});
// hoe dankbaar een object is met een kleine telescoop (eigen inschatting, pas gerust aan)
const TOP = new Set(
    'M42 M31 M45 M13 M27 M51 M81 M82 M8 M16 M17 M20 M33 M101 NGC7000 NGC6960 NGC6992 NGC7293 IC434 NGC2237 NGC4565'.split(
      ' ',
    ),
  ),
  MOOI = new Set(
    'M1 M57 M3 M5 M22 M92 M63 M64 M65 M66 M97 M104 M106 M78 NGC6888 IC5146 IC1396 NGC7380 NGC7023 NGC6946 NGC7635 NGC281 IC1805 IC1848 NGC869 NGC1499 NGC891 IC405 IC410 IC443 NGC2024 NGC2264 NGC2359 NGC3628 NGC4631 NGC253'.split(
      ' ',
    ),
  ),
  AARDIG = new Set('M11 M35 M37 M44 M46 NGC457 NGC7789 NGC7331 NGC2903 M43 M76 M83 M94'.split(' '));
/** Nevels die sterlicht weerkaatsen: daar moet het lijnenfilter juist uit. */
const REFLECTIE = new Set(['M45', 'M78', 'NGC7023']);
/** Praktische tip per object. */
const TIPS = {
  M42: 'De kern raakt snel overbelicht, dus houd de losse opnames kort. Neem M43 en de nevelslierten eromheen mee in het kader.',
  M31: 'Veel groter dan het beeld. Zonder mozaïek krijg je alleen de kern met de binnenste stofbanden. M32 en M110 liggen ernaast.',
  M33: 'Groot maar zwak: het totaal aan belichting telt hier zwaarder dan bij andere heldere stelsels.',
  M45: 'De blauwe nevel is weerkaatst sterlicht, daarom moet het LP-filter uit.',
  M78: 'Een reflectienevel: het LP-filter zou juist het licht van de nevel wegnemen.',
  NGC7023: 'Een reflectienevel met zwak stof eromheen. Bewaar hem voor een maanloze nacht.',
  M1: 'Klein maar helder. Met het LP-filter komen de rode draden naar voren.',
  M13: 'Kort belichten houdt de sterren in de kern van elkaar gescheiden.',
  M44: 'Helder en ruim. Kort belichten is genoeg, de heldere sterren lopen anders dicht.',
  M81: 'M82 ligt er vlak naast: schuif het kader zo dat beide erin passen.',
  M82: 'Zet M81 mee in het kader. Met een extra sessie met het LP-filter aan worden de rode uitstromen zichtbaar.',
  M51: 'Het begeleidende stelsel NGC 5195 valt vanzelf in beeld.',
  M65: 'Schuif het kader zo dat M66 meekomt.',
  M66: 'Schuif het kader zo dat M65 meekomt.',
  NGC3628: 'Vormt met M65 en M66 het Leeuwtriplet. Alle drie samen lukt het best met een klein mozaïek.',
  M97: 'M108 ligt dichtbij en past bij goed kaderen mee in beeld.',
  M108: 'De Uilnevel (M97) ligt dichtbij en past bij goed kaderen mee in beeld.',
  M57: 'Erg klein. Geen mozaïek gebruiken en achteraf bijsnijden.',
  M76: 'Klein en zwak. Achteraf bijsnijden.',
  NGC2392: 'Piepklein, je ziet vooral kleur en vorm. Achteraf flink bijsnijden.',
  NGC6543: 'Piepklein en helder. Achteraf flink bijsnijden.',
  IC405: 'Zwakke nevel rond de ster AE Aurigae. Meer uren maken hier het grootste verschil.',
  IC410: 'De twee kikkervisjes zitten dicht bij de kern. Ligt vlak bij IC 405.',
  IC434:
    'Alnitak staat vlakbij en geeft snel strooilicht. Zet de Paardenkop midden in beeld, dan komt de Vlamnevel aan de rand mee.',
  NGC2024: 'Houd Alnitak liefst net buiten beeld tegen strooilicht.',
  NGC1499: 'Langgerekt en zwak. Zonder mozaïek pak je een mooi deel van de rand.',
  IC1805: 'Het hart is veel groter dan het beeld. De heldere kern Melotte 15 is los ook een mooi doel.',
  IC1848: 'Kies zonder mozaïek de heldere kant van de nevel.',
  NGC2237: 'Vult het beeld ruim. Een mozaïek geeft lucht rond de roos.',
  NGC7000: 'Richt zonder mozaïek op de Cygnuswand, het helderste deel (de "Golf van Mexico").',
  NGC6960:
    'De ster 52 Cygni staat op de nevel. Leg de sliert langs de lange kant van het beeld als de stand dat toelaat.',
  NGC6992: 'Langgerekt; een licht mozaïek voorkomt dat de uiteinden buiten beeld vallen.',
  IC1396: 'Kies zonder mozaïek de Olifantsslurf zelf (IC 1396A).',
  NGC869: 'Beide hopen moeten net in de breedte of lengte passen, controleer het kader voor je start.',
  NGC281: 'Past goed in één beeld. Laat wat ruimte rond de "mond".',
  M27: 'Een van de dankbaarste planetaire nevels: al na een half uur mooi.',
  M101: 'Lage oppervlaktehelderheid. Kies een donkere, maanloze nacht.',
  NGC891: 'Van opzij gezien; de stofband komt pas met veel belichting los.',
  M8: 'Staat bij ons laag. Kies een plek met vrij zicht op het zuiden.',
  M16: 'Staat bij ons laag. Kies een plek met vrij zicht op het zuiden.',
  M20: 'Rood én blauw. Het filter versterkt het rode deel; zonder filter komt het blauw beter uit.',
};

/** Aanbevolen totale belichting in minuten, waar die afwijkt van de vuistregel per soort. */
const BELICHTING = { M42: 60, M45: 120, M1: 120, M27: 60 };
/** Objecten met een kern die snel overbelicht raakt: altijd kort belichten. */
const FELLE_KERN = new Set(['M42']);

export function afmeting(o) {
  const [a, b] = (MAAT[o.id] || '10').split('x').map(Number);
  return { lengte: Math.max(a, b || a), breedte: Math.min(a, b || a) };
}
export const isReflectienevel = o => REFLECTIE.has(o.id);
export const heeftFelleKern = o => FELLE_KERN.has(o.id);
export const eigenBelichting = o => BELICHTING[o.id];
export const tipVoor = o => TIPS[o.id];

/** Hoe mooi een object wordt met een kleine telescoop, van 0 tot 1. */
export function dankbaarheid(o) {
  if (TOP.has(o.id)) return 1;
  if (MOOI.has(o.id)) return 0.75;
  return AARDIG.has(o.id) || o.t === 'b' ? 0.45 : 0.15;
}
