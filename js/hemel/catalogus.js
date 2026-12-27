// Catalogus: 110 Messier-objecten + populaire Seestar-doelen. nr|RA u m.m|Dec g m|magnitude|sterrenbeeld (J2000)
const MESSIER = `1|05 34.5|+22 01|8.4|Tau
2|21 33.5|-00 49|6.5|Aqr
3|13 42.2|+28 23|6.2|CVn
4|16 23.6|-26 32|5.6|Sco
5|15 18.6|+02 05|5.6|Ser
6|17 40.1|-32 13|5.3|Sco
7|17 53.9|-34 49|4.1|Sco
8|18 03.8|-24 23|6.0|Sgr
9|17 19.2|-18 31|7.7|Oph
10|16 57.1|-04 06|6.6|Oph
11|18 51.1|-06 16|6.3|Sct
12|16 47.2|-01 57|6.7|Oph
13|16 41.7|+36 28|5.8|Her
14|17 37.6|-03 15|7.6|Oph
15|21 30.0|+12 10|6.2|Peg
16|18 18.8|-13 47|6.4|Ser
17|18 20.8|-16 11|7.0|Sgr
18|18 19.9|-17 08|7.5|Sgr
19|17 02.6|-26 16|6.8|Oph
20|18 02.6|-23 02|9.0|Sgr
21|18 04.6|-22 30|6.5|Sgr
22|18 36.4|-23 54|5.1|Sgr
23|17 56.8|-19 01|6.9|Sgr
24|18 16.9|-18 29|4.6|Sgr
25|18 31.6|-19 15|6.5|Sgr
26|18 45.2|-09 24|8.0|Sct
27|19 59.6|+22 43|7.4|Vul
28|18 24.5|-24 52|6.8|Sgr
29|20 23.9|+38 32|7.1|Cyg
30|21 40.4|-23 11|7.2|Cap
31|00 42.7|+41 16|3.4|And
32|00 42.7|+40 52|8.1|And
33|01 33.9|+30 39|5.7|Tri
34|02 42.0|+42 47|5.5|Per
35|06 08.9|+24 20|5.3|Gem
36|05 36.1|+34 08|6.3|Aur
37|05 52.4|+32 33|6.2|Aur
38|05 28.4|+35 50|7.4|Aur
39|21 32.2|+48 26|5.2|Cyg
40|12 22.4|+58 05|8.4|UMa
41|06 46.0|-20 44|4.6|CMa
42|05 35.4|-05 27|4.0|Ori
43|05 35.6|-05 16|9.0|Ori
44|08 40.1|+19 59|3.7|Cnc
45|03 47.0|+24 07|1.6|Tau
46|07 41.8|-14 49|6.0|Pup
47|07 36.6|-14 30|5.2|Pup
48|08 13.8|-05 48|5.5|Hya
49|12 29.8|+08 00|8.4|Vir
50|07 03.2|-08 20|6.3|Mon
51|13 29.9|+47 12|8.4|CVn
52|23 24.2|+61 35|7.3|Cas
53|13 12.9|+18 10|7.6|Com
54|18 55.1|-30 29|7.6|Sgr
55|19 40.0|-30 58|6.3|Sgr
56|19 16.6|+30 11|8.3|Lyr
57|18 53.6|+33 02|8.8|Lyr
58|12 37.7|+11 49|9.7|Vir
59|12 42.0|+11 39|9.6|Vir
60|12 43.7|+11 33|8.8|Vir
61|12 21.9|+04 28|9.7|Vir
62|17 01.2|-30 07|6.5|Oph
63|13 15.8|+42 02|8.6|CVn
64|12 56.7|+21 41|8.5|Com
65|11 18.9|+13 05|9.3|Leo
66|11 20.2|+12 59|8.9|Leo
67|08 50.4|+11 49|6.1|Cnc
68|12 39.5|-26 45|7.8|Hya
69|18 31.4|-32 21|7.6|Sgr
70|18 43.2|-32 18|7.9|Sgr
71|19 53.8|+18 47|8.2|Sge
72|20 53.5|-12 32|9.3|Aqr
73|20 58.9|-12 38|9.0|Aqr
74|01 36.7|+15 47|9.4|Psc
75|20 06.1|-21 55|8.5|Sgr
76|01 42.4|+51 34|10.1|Per
77|02 42.7|-00 01|8.9|Cet
78|05 46.7|+00 03|8.3|Ori
79|05 24.5|-24 33|7.7|Lep
80|16 17.0|-22 59|7.3|Sco
81|09 55.6|+69 04|6.9|UMa
82|09 55.8|+69 41|8.4|UMa
83|13 37.0|-29 52|7.6|Hya
84|12 25.1|+12 53|9.1|Vir
85|12 25.4|+18 11|9.1|Com
86|12 26.2|+12 57|8.9|Vir
87|12 30.8|+12 24|8.6|Vir
88|12 32.0|+14 25|9.6|Com
89|12 35.7|+12 33|9.8|Vir
90|12 36.8|+13 10|9.5|Vir
91|12 35.4|+14 30|10.2|Com
92|17 17.1|+43 08|6.4|Her
93|07 44.6|-23 52|6.0|Pup
94|12 50.9|+41 07|8.2|CVn
95|10 44.0|+11 42|9.7|Leo
96|10 46.8|+11 49|9.2|Leo
97|11 14.8|+55 01|9.9|UMa
98|12 13.8|+14 54|10.1|Com
99|12 18.8|+14 25|9.9|Com
100|12 22.9|+15 49|9.3|Com
101|14 03.2|+54 21|7.9|UMa
102|15 06.5|+55 46|9.9|Dra
103|01 33.2|+60 42|7.4|Cas
104|12 40.0|-11 37|8.0|Vir
105|10 47.8|+12 35|9.3|Leo
106|12 19.0|+47 18|8.4|CVn
107|16 32.5|-13 03|7.9|Oph
108|11 11.5|+55 40|10.0|UMa
109|11 57.6|+53 23|9.8|UMa
110|00 40.4|+41 41|8.5|And`;
const EXTRA = `NGC7000|20 58.8|+44 20|4|Cyg|n|Noord-Amerikanevel
IC5070|20 50.8|+44 21|8|Cyg|n|Pelikaannevel
NGC6960|20 45.7|+30 43|7|Cyg|s|Sluiernevel (west)
NGC6992|20 56.4|+31 43|7|Cyg|s|Sluiernevel (oost)
NGC6888|20 12.1|+38 21|7.4|Cyg|n|Sikkelnevel
IC5146|21 53.5|+47 16|7.2|Cyg|n|Coconnevel
IC1396|21 39.1|+57 30|3.5|Cep|n|Olifantsslurfnevel
NGC7380|22 47.0|+58 06|7.2|Cep|n|Tovenaarsnevel
NGC7023|21 01.6|+68 10|7|Cep|n|Irisnevel
NGC6946|20 34.9|+60 09|8.9|Cep|g|Vuurwerkstelsel
NGC7635|23 20.7|+61 12|10|Cas|n|Zeepbelnevel
NGC281|00 52.8|+56 37|7.4|Cas|n|Pacmannevel
NGC457|01 19.1|+58 20|6.4|Cas|o|Uilhoop
NGC7789|23 57.0|+56 44|6.7|Cas|o|Roos van Caroline
IC1805|02 33.4|+61 27|6.5|Cas|n|Hartnevel
IC1848|02 51.2|+60 26|6.5|Cas|n|Zielnevel
NGC869|02 19.0|+57 08|4.3|Per|o|Dubbele sterrenhoop
NGC1499|04 03.3|+36 25|6|Per|n|Californiënevel
NGC891|02 22.6|+42 21|9.9|And|g|
NGC7331|22 37.1|+34 25|9.5|Peg|g|
IC405|05 16.2|+34 16|6|Aur|n|Vlammende-sternevel
IC410|05 22.6|+33 31|7.5|Aur|n|Kikkervisjesnevel
IC443|06 17.0|+22 31|8|Gem|s|Kwalnevel
NGC2392|07 29.2|+20 55|9.2|Gem|p|Eskimonevel
IC434|05 40.9|-02 28|7.3|Ori|n|Paardenkopnevel
NGC2024|05 41.9|-01 51|7.2|Ori|n|Vlamnevel
NGC2237|06 32.3|+05 03|6|Mon|n|Rosettenevel
NGC2264|06 41.1|+09 53|4|Mon|n|Kegelnevel en Kerstboomhoop
NGC2359|07 18.6|-13 12|8|CMa|n|Helm van Thor
NGC2903|09 32.2|+21 30|9|Leo|g|
NGC3628|11 20.3|+13 36|9.5|Leo|g|Hamburgerstelsel
NGC4565|12 36.3|+25 59|9.6|Com|g|Naaldstelsel
NGC4631|12 42.1|+32 32|9.2|CVn|g|Walvisstelsel
NGC6543|17 58.6|+66 38|8.1|Dra|p|Kattenoognevel
NGC7293|22 29.6|-20 48|7.3|Aqr|p|Helixnevel
NGC253|00 47.6|-25 17|7.6|Scl|g|Beeldhouwerstelsel`;
const NAMEN = {
  1: 'Krabnevel',
  6: 'Vlinderhoop',
  7: 'Hoop van Ptolemaeus',
  8: 'Lagunenevel',
  11: 'Wilde-eendenhoop',
  13: 'Herculeshoop',
  16: 'Adelaarsnevel',
  17: 'Omeganevel',
  20: 'Trifidnevel',
  24: 'Sagittarius-sterwolk',
  27: 'Halternevel',
  31: 'Andromedastelsel',
  33: 'Driehoekstelsel',
  42: 'Orionnevel',
  43: 'Nevel van De Mairan',
  44: 'Kribbe',
  45: 'Plejaden',
  51: 'Draaikolkstelsel',
  57: 'Ringnevel',
  63: 'Zonnebloemstelsel',
  64: 'Zwarte-oogstelsel',
  76: 'Kleine Halternevel',
  81: 'Stelsel van Bode',
  82: 'Sigaarstelsel',
  83: 'Zuidelijk Windmolenstelsel',
  97: 'Uilnevel',
  101: 'Windmolenstelsel',
  102: 'Spoelstelsel (NGC 5866)',
  104: 'Sombrerostelsel',
};
export const SOORTEN = {
  g: 'Sterrenstelsel',
  b: 'Bolvormige sterrenhoop',
  o: 'Open sterrenhoop',
  n: 'Nevel',
  p: 'Planetaire nevel',
  s: 'Supernovarest',
  x: 'Overig',
};
export const SOORT_KORT = {
  g: 'sterrenstelsel',
  b: 'bolhoop',
  o: 'open hoop',
  n: 'nevel',
  p: 'planetaire nevel',
  s: 'supernovarest',
  x: 'overig',
};
const SOORT = {};
const zet = (t, l) => l.forEach(n => (SOORT[n] = t));
zet(
  'b',
  [
    2, 3, 4, 5, 9, 10, 12, 13, 14, 15, 19, 22, 28, 30, 53, 54, 55, 56, 62, 68, 69, 70, 71, 72, 75, 79, 80, 92,
    107,
  ],
);
zet(
  'o',
  [6, 7, 11, 18, 21, 23, 25, 26, 29, 34, 35, 36, 37, 38, 39, 41, 44, 45, 46, 47, 48, 50, 52, 67, 93, 103],
);
zet('p', [27, 57, 76, 97]);
zet('s', [1]);
zet('n', [8, 16, 17, 20, 42, 43, 78]);
zet('x', [24, 40, 73]);
const hm = s => {
    const [a, b] = s.split(' ');
    return (+a + b / 60) * 15;
  },
  dm = s => {
    const n = s[0] === '-' ? -1 : 1,
      [a, b] = s.slice(1).split(' ');
    return n * (+a + b / 60);
  };
/**
 * Alle vaste objecten: { id, ra, dec, mag, con, t (soort), naam, m (Messier-nummer) }.
 * Een object dat beweegt, zoals een komeet, kan later een functie positie(tijd) krijgen; zie sterrenkunde.js.
 */
export const CATALOGUS = [
  ...MESSIER.split('\n').map(r => {
    const [n, ra, de, m, c] = r.split('|');
    return {
      id: 'M' + n,
      m: +n,
      ra: hm(ra),
      dec: dm(de),
      mag: +m,
      con: c,
      t: SOORT[n] || 'g',
      naam: NAMEN[n] || '',
    };
  }),
  ...EXTRA.split('\n').map(r => {
    const [id, ra, de, m, c, t, naam] = r.split('|');
    return { id, ra: hm(ra), dec: dm(de), mag: +m, con: c, t, naam };
  }),
];
export const OBJECT = Object.fromEntries(CATALOGUS.map(o => [o.id, o]));
// Heldere sterren per sterrenbeeld: letter RA(uur) Dec mag; daarna de lijnen
/** Heldere sterren per sterrenbeeld (p) en de lijnen ertussen (l). */
export const STERRENBEELDEN =
  `Cassiopeia|b .15 59.15 2.3,a .675 56.54 2.2,g .945 60.72 2.5,d 1.43 60.24 2.7,e 1.907 63.67 3.4|bagde
Cepheus|a 21.31 62.59 2.5,b 21.48 70.56 3.2,g 23.656 77.63 3.2,i 22.83 66.2 3.5,z 22.18 58.2 3.4|abgiza
Kleine Beer|a 2.53 89.26 2,d 17.54 86.59 4.4,e 16.77 82.04 4.2,z 15.73 77.79 4.3,h 16.29 75.76 5,b 14.845 74.16 2.1,g 15.345 71.83 3|adezbghz
Grote Beer|a 11.062 61.75 1.8,b 11.03 56.38 2.4,g 11.897 53.69 2.4,d 12.257 57.03 3.3,e 12.9 55.96 1.8,z 13.4 54.93 2.2,h 13.79 49.31 1.9|hzedgbad
Draak|g 17.943 51.49 2.2,b 17.507 52.3 2.8,x 17.89 56.87 3.7,d 19.21 67.66 3.1,z 17.146 65.71 3.2,h 16.4 61.51 2.7,t 16.03 58.57 4,i 15.415 58.97 3.3,a 14.073 64.38 3.7,k 12.558 69.79 3.9,l 11.523 69.33 3.8|xbgxdzhtiakl
Perseus|h 2.845 55.9 3.8,g 3.08 53.51 2.9,a 3.405 49.86 1.8,d 3.715 47.79 3,e 3.964 40.01 2.9,z 3.902 31.88 2.9,b 3.136 40.96 2.1|hgadez ab
Andromeda|a .14 29.09 2.1,d .655 30.86 3.3,b 1.162 35.62 2.1,g 2.065 42.33 2.1,m .946 38.5 3.9|adbg bm
Pegasus|b 23.063 28.08 2.4,a 23.079 15.21 2.5,g .22 15.18 2.8,s .14 29.09 2.1,z 22.69 10.83 3.4,t 22.17 6.2 3.5,e 21.736 9.88 2.4,h 22.717 30.22 2.9|bagsbh azte
Ram|a 2.12 23.46 2,b 1.911 20.81 2.6,c 2.833 27.26 3.6|cab
Driehoek|a 1.885 29.58 3.4,b 2.159 34.99 3,g 2.289 33.85 4|abga
Stier|a 4.599 16.51 .9,b 5.438 28.61 1.7,z 5.627 21.14 3,g 4.33 15.63 3.7,e 4.477 19.18 3.5,l 4.011 12.49 3.4|zagl geb
Voerman|a 5.278 46 .1,b 5.992 44.95 1.9,t 5.995 37.21 2.6,n 5.438 28.61 1.7,i 4.95 33.17 2.7,e 5.033 43.82 3|abtniea
Orion|a 5.919 7.41 .5,b 5.242 -8.2 .1,g 5.419 6.35 1.6,k 5.796 -9.67 2.1,z 5.679 -1.94 1.8,e 5.604 -1.2 1.7,d 5.533 -.3 2.2,l 5.585 9.93 3.4|azkbdgla zed
Grote Hond|a 6.752 -16.72 -1.5,b 6.378 -17.96 2,e 6.977 -28.97 1.5,d 7.14 -26.39 1.8,h 7.402 -29.3 2.4|bade dh
Kleine Hond|a 7.655 5.22 .4,b 7.453 8.29 2.9|ab
Tweelingen|a 7.577 31.89 1.6,b 7.755 28.03 1.1,g 6.629 16.4 1.9,m 6.383 22.51 2.9,e 6.732 25.13 3,d 7.335 21.98 3.5,z 7.068 20.57 4|meabdzg
Leeuw|a 10.14 11.97 1.4,g 10.333 19.84 2,h 10.122 16.76 3.5,z 10.278 23.42 3.4,m 9.879 26.01 3.9,e 9.764 23.77 3,d 11.235 20.52 2.6,t 11.237 15.43 3.3,b 11.818 14.57 2.1|emzghatbdg dt
Waterslang|a 9.46 -8.66 2|
Boötes|a 14.261 19.18 0,e 14.75 27.07 2.4,d 15.258 33.31 3.5,b 15.032 40.39 3.5,g 14.535 38.31 3,r 14.53 30.37 3.6,h 13.911 18.4 2.7|haedbgra
Noorderkroon|t 15.549 31.36 4.1,b 15.464 29.11 3.7,a 15.578 26.71 2.2,g 15.712 26.3 3.8,e 15.96 26.88 4.1|tbage
Maagd|a 13.42 -11.16 1,g 12.694 -1.45 2.7,d 12.927 3.4 3.4,e 13.036 10.96 2.8,z 13.578 -.6 3.4,b 11.845 1.76 3.6,h 12.33 -.67 3.9|bhga gde az
Raaf|g 12.263 -17.54 2.6,d 12.498 -16.52 2.9,b 12.573 -23.4 2.6,e 12.169 -22.62 3|gdbeg
Jachthonden|a 12.934 38.32 2.9,b 12.562 41.36 4.2|ab
Hercules|b 16.504 21.49 2.8,z 16.688 31.6 2.8,h 16.715 38.92 3.5,p 17.25 36.81 3.2,e 17.005 30.93 3.9,d 17.25 24.84 3.1|bzhpezed
Lier|a 18.616 38.78 0,z 18.746 37.6 4.3,b 18.835 33.36 3.5,g 18.982 32.69 3.2,d 18.908 36.9 4.3|azbgdz
Zwaan|a 20.69 45.28 1.3,g 20.37 40.26 2.2,b 19.512 27.96 3.1,e 20.77 33.97 2.5,d 19.75 45.13 2.9,z 21.216 30.23 3.2|agb dgez
Arend|a 19.846 8.87 .8,g 19.771 10.61 2.7,b 19.922 6.41 3.7,z 19.09 13.86 3,d 19.425 3.11 3.4,t 20.188 -.82 3.2,l 19.104 -4.88 3.4|zgabt adl
Dolfijn|e 20.553 11.3 4,b 20.626 14.6 3.6,a 20.66 15.91 3.8,g 20.777 16.12 4,d 20.724 15.07 4.4|ebagdb
Slangendrager|a 17.582 12.56 2.1,b 17.724 4.57 2.8,h 17.173 -15.72 2.4,z 16.619 -10.57 2.6,d 16.239 -3.69 2.7,k 16.961 9.38 3.2|abhzdka
Schorpioen|b 16.09 -19.81 2.6,d 16.005 -22.62 2.3,p 15.98 -26.11 2.9,a 16.49 -26.43 1,t 16.598 -28.22 2.8,e 16.836 -34.29 2.3|bdp date
Boogschutter|g 18.097 -30.42 3,d 18.35 -29.83 2.7,e 18.403 -34.38 1.8,l 18.466 -25.42 2.8,f 18.761 -26.99 3.2,s 18.921 -26.3 2,t 19.116 -27.67 3.3,z 19.043 -29.88 2.6|gdeg dlfdz ezfstz
Waterman|b 21.526 -5.57 2.9,a 22.096 -.32 2.9,z 22.48 -.02 3.7,d 22.911 -15.82 3.3|bazd
Steenbok|a 20.3 -12.54 3.6,b 20.35 -14.78 3.1,d 21.784 -16.13 2.9|abd
Zuidervis|a 22.96 -29.62 1.2|
Walvis|b .726 -17.99 2,h 1.143 -10.18 3.4,o 2.32 -2.98 3,g 2.72 3.24 3.5,a 3.038 4.09 2.5|bhoga
Haas|a 5.545 -17.82 2.6,b 5.47 -20.76 2.8|ab`
    .split('\n')
    .map(r => {
      const [naam, s, l] = r.split('|'),
        p = {};
      s.split(',').forEach(x => {
        const [k, a, d, m] = x.split(' ');
        p[k] = { ra: a * 15, dec: +d, mag: +m };
      });
      return { naam, p, l: l ? l.split(' ') : [] };
    });
