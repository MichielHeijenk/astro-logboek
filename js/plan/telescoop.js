// Eigenschappen van de telescoop. Een tweede toestel is een extra profiel met dezelfde velden.

export const TELESCOPEN = {
  s50: {
    naam: 'Seestar S50',
    /** Beeldveld in boogminuten, staand. */
    beeld: { breedte: 43, hoogte: 77 },
    filter: { aan: 'LP aan', uit: 'LP uit', naam: 'Lichtvervuilingsfilter' },
    /** Aanbevolen seconden per opname, per opstelling en soort doel. */
    belichting: {
      kort: 10,
      azimutaal: { nevel: 20, overig: 10 },
      equatoriaal: { nevel: 30, overig: 20 },
    },
  },
};
export const TELESCOOP = TELESCOPEN.s50;
