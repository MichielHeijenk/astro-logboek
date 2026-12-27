// Dunne laag over IndexedDB. De naam, versie en vakken blijven gelijk: hierin staan bestaande gegevens.
//   docs   "opnames/<id>" -> record        blobs  <foto-id> -> Blob
//   rij    pad in GitHub -> wat er nog verstuurd moet worden
//   sha    pad in GitHub -> versie die dit apparaat kent

const NAAM = 'astro-logboek';
const VERSIE = 1;
const VAKKEN = ['docs', 'blobs', 'rij', 'sha'];

let verbinding = null;

function open() {
  verbinding ??= new Promise((klaar, mislukt) => {
    const verzoek = indexedDB.open(NAAM, VERSIE);
    verzoek.onupgradeneeded = () => {
      for (const vak of VAKKEN) {
        if (!verzoek.result.objectStoreNames.contains(vak)) verzoek.result.createObjectStore(vak);
      }
    };
    verzoek.onsuccess = () => {
      // een nieuwere versie in een ander tabblad mag niet op dit tabblad hoeven wachten
      verzoek.result.onversionchange = () => {
        verzoek.result.close();
        verbinding = null;
      };
      klaar(verzoek.result);
    };
    verzoek.onerror = () => {
      verbinding = null;
      mislukt(verzoek.error);
    };
  });
  return verbinding;
}

/** Voert werk uit in een transactie: alles lukt, of er verandert niets. */
export async function transactie(vakken, modus, werk) {
  const db = await open();
  return new Promise((klaar, mislukt) => {
    const t = db.transaction(vakken, modus);
    let uitkomst;
    werk(
      naam => t.objectStore(naam),
      waarde => (uitkomst = waarde),
    );
    t.oncomplete = () => klaar(uitkomst);
    t.onerror = t.onabort = () => mislukt(t.error || Error('opslaan is afgebroken'));
  });
}

export const lees = (vak, sleutel) =>
  transactie([vak], 'readonly', (in_, geef) => {
    const v = in_(vak).get(sleutel);
    v.onsuccess = () => geef(v.result);
  });

export const sleutels = vak =>
  transactie([vak], 'readonly', (in_, geef) => {
    const v = in_(vak).getAllKeys();
    v.onsuccess = () => geef(v.result);
  });

/** Alle sleutels en waarden van een vak, eventueel alleen met een bepaald begin. */
export const leesAlles = (vak, begin = '') =>
  transactie([vak], 'readonly', (in_, geef) => {
    const bereik = begin ? IDBKeyRange.bound(begin, begin + '\uffff') : undefined;
    const k = in_(vak).getAllKeys(bereik);
    const v = in_(vak).getAll(bereik);
    v.onsuccess = () => geef(new Map(k.result.map((sleutel, i) => [sleutel, v.result[i]])));
  });
