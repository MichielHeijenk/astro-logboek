// Getallen, datums en tijden als Nederlandse tekst.

export const tweeCijfers = n => String(n).padStart(2, '0');
export const formatDatum = (t, opties) => new Intl.DateTimeFormat('nl-NL', opties).format(t);
export const getalTekst = (n, decimalen = 1) =>
  n.toLocaleString('nl-NL', { maximumFractionDigits: decimalen });
export const datumTekst = t =>
  t ? formatDatum(t, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Datum onbekend';
export const uurTekst = t => formatDatum(t, { hour: '2-digit', minute: '2-digit' });

/** Seconden als "45 s", "30 min" of "2 u 27 min". */
export function duurTekst(seconden) {
  if (!seconden) return 'Onbekend';
  if (seconden < 60) return getalTekst(seconden) + ' s';
  const minuten = Math.round(seconden / 60);
  if (minuten < 60) return minuten + ' min';
  const rest = minuten % 60;
  return Math.floor(minuten / 60) + ' u' + (rest ? ` ${rest} min` : '');
}

/** Lokale datum als jjjj-mm-dd, zoals een datumveld die gebruikt. */
export function datumSleutel(tijd) {
  const d = new Date(tijd);
  return `${d.getFullYear()}-${tweeCijfers(d.getMonth() + 1)}-${tweeCijfers(d.getDate())}`;
}

/** De avond waar een tijdstip bij hoort: tot 12 uur 's middags is dat de vorige dag. */
export function nachtSleutel(tijd) {
  const d = new Date(tijd);
  if (d.getHours() < 12) d.setDate(d.getDate() - 1);
  return datumSleutel(d);
}

/** Lokale datum en tijd voor een datetime-local-veld. */
export function tijdVeld(tijd) {
  const d = new Date(tijd);
  return `${datumSleutel(d)}T${tweeCijfers(d.getHours())}:${tweeCijfers(d.getMinutes())}`;
}

/** Zacht afbreekstreepje voor lange namen op smalle tegels. */
export const afbreekbaar = naam => naam.replace(/(\S{3})(stelsel|nevel|hoop)\b/g, '$1\u00AD$2');
