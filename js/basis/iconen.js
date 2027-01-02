// Lijniconen op een raster van 24, en de maan met zijn echte schijngestalte.

import { svg } from './dom.js';

const PADEN = {
  plus: 'M12 5v14M5 12h14',
  sluit: 'M6 6l12 12M18 6L6 18',
  links: 'M15 5l-7 7 7 7',
  rechts: 'M9 5l7 7-7 7',
  potlood: 'M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3',
  ster: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  kaart: 'M12 21s-6-5.5-6-10.5a6 6 0 0 1 12 0C18 15.5 12 21 12 21zM12 12.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  prullenbak: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  foto: 'M4 6h16v13H4zM4 16l5-5 4 4 3-2 4 4',
  doel: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  wind: 'M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7',
  dauw: 'M12 4s-6 6.5-6 10.5a6 6 0 0 0 12 0C18 10.5 12 4 12 4z',
  regen:
    'M7 15a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.500 1.500A3.300 3.300 0 0 1 17.500 15zM8 18l-1 3M12.500 18l-1 3M17 18l-1 3',
  modellen: 'M4 12.5l4 4L15 8M12 15.5l1 1L20 8',
  donker:
    'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 16a4 4 0 0 0 0-8z',
  klok: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  filter: 'M4 5h16l-6 7v6l-4 2v-8z',
  kader: 'M8 3H5v4M16 3h3v4M8 21H5v-4M16 21h3v-4M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  hoogte: 'M3 19h18M5 16C8 7 16 7 19 16M12 9V5M10 7l2-2 2 2',
  kalender: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
};

export function icoon(naam) {
  const s = svg('svg', { viewBox: '0 0 24 24', class: 'icoon', 'aria-hidden': 'true' });
  s.append(svg('path', { d: PADEN[naam] }));
  return s;
}

/** Maantje: licht is het verlichte deel (0-1), wassend: verlicht aan de rechterkant. */
export function maanIcoon({ licht, wassend }) {
  const s = svg('svg', { viewBox: '0 0 20 20', class: 'maantje', 'aria-hidden': 'true' });
  const breed = Math.abs(1 - 2 * licht) * 9;
  const bol = licht > 0.5 ? 1 : 0;
  const d = `M10 1A9 9 0 0 1 10 19A${breed.toFixed(2)} 9 0 0 ${bol} 10 1Z`;
  const deel = svg('path', { d, class: 'maan-licht' });
  if (!wassend) deel.setAttribute('transform', 'rotate(180 10 10)');
  s.append(svg('circle', { cx: 10, cy: 10, r: 9, class: 'maan-donker' }), deel);
  return s;
}
