// Nagemaakte browser en GitHub, net genoeg om de opslag zonder browser te testen.

import { randomUUID } from 'node:crypto';

// ---------- IndexedDB: transacties met kopieën, zodat een afgebroken transactie niets verandert

class NepVerzoek {
  constructor(bijKlaar) {
    this.bijKlaar = bijKlaar;
  }
}

function maakIndexedDB() {
  const databases = new Map();
  const open = naam => {
    const verzoek = {};
    setTimeout(() => {
      const nieuw = !databases.has(naam);
      if (nieuw) databases.set(naam, new Map());
      const vakken = databases.get(naam);
      verzoek.result = {
        objectStoreNames: { contains: vak => vakken.has(vak) },
        createObjectStore: vak => vakken.set(vak, new Map()),
        close() {},
        transaction: () => maakTransactie(vakken),
      };
      if (nieuw) verzoek.onupgradeneeded?.();
      verzoek.onsuccess?.();
    });
    return verzoek;
  };
  return { open, databases };
}

function maakTransactie(vakken) {
  const wachtend = [];
  const t = {
    objectStore(naam) {
      const vak = vakken.get(naam);
      const doe = werk => {
        const verzoek = new NepVerzoek(werk);
        wachtend.push(verzoek);
        return verzoek;
      };
      const binnen = bereik =>
        [...vak.keys()].sort().filter(k => !bereik || (k >= bereik.van && k <= bereik.tot));
      return {
        get: k => doe(() => structuredClone(vak.get(k))),
        put: (v, k) => doe(() => void vak.set(k, structuredClone(v))),
        delete: k => doe(() => void vak.delete(k)),
        clear: () => doe(() => vak.clear()),
        getAllKeys: b => doe(() => binnen(b)),
        getAll: b => doe(() => binnen(b).map(k => structuredClone(vak.get(k)))),
      };
    },
  };
  const verder = () => {
    const verzoek = wachtend.shift();
    if (!verzoek) return t.oncomplete?.();
    verzoek.result = verzoek.bijKlaar();
    verzoek.onsuccess?.();
    queueMicrotask(verder);
  };
  setTimeout(verder);
  return t;
}

// ---------- GitHub

export class NepGithub {
  bestanden = new Map(); // pad -> { sha, tekst }
  blobs = new Map();
  verzoeken = [];
  prive = true;
  sleutelGeldig = true;
  online = true;
  /** Paden waarvoor schrijven mislukt, met de statuscode. */
  weiger = new Map();
  /** Wordt aangeroepen voor elk antwoord; handig om tussendoor iets te veranderen. */
  tussendoor = async () => {};

  zet(pad, inhoud) {
    const tekst = typeof inhoud === 'string' ? inhoud : JSON.stringify(inhoud);
    const sha = randomUUID();
    this.bestanden.set(pad, { sha, tekst });
    this.blobs.set(sha, tekst);
    return sha;
  }
  lees(pad) {
    const b = this.bestanden.get(pad);
    return b && JSON.parse(b.tekst);
  }

  fetch = async (adres, { method = 'GET', body } = {}) => {
    if (!this.online) throw new TypeError('Failed to fetch');
    const pad = decodeURIComponent(new URL(adres).pathname.replace(/^\/repos\/[^/]+\/[^/]+/, ''));
    this.verzoeken.push(`${method} ${pad}`);
    const antwoord = this.#antwoord(method, pad, body && JSON.parse(body));
    await this.tussendoor(method, pad);
    return antwoord;
  };

  #antwoord(method, pad, body) {
    const json = (status, inhoud) => new Response(JSON.stringify(inhoud), { status });
    if (!this.sleutelGeldig) return json(401, {});
    if (pad === '') return json(200, { private: this.prive, default_branch: 'main' });
    if (pad.startsWith('/git/trees/')) {
      const tree = [...this.bestanden].map(([path, { sha }]) => ({ type: 'blob', path, sha }));
      return tree.length ? json(200, { tree }) : json(409, {});
    }
    if (pad.startsWith('/git/blobs/')) return new Response(this.blobs.get(pad.slice(11)));
    const bestand = pad.replace('/contents/', '');
    const huidig = this.bestanden.get(bestand);
    if (method === 'GET') return huidig ? json(200, { sha: huidig.sha }) : json(404, {});
    if (this.weiger.has(bestand)) return json(this.weiger.get(bestand), {});
    if (method === 'DELETE') {
      if (!huidig) return json(404, {});
      if (huidig.sha !== body.sha) return json(409, {});
      this.bestanden.delete(bestand);
      return json(200, {});
    }
    if (huidig && huidig.sha !== body.sha) return json(body.sha ? 409 : 422, {});
    const sha = this.zet(bestand, Buffer.from(body.content, 'base64').toString());
    return json(200, { content: { sha } });
  }
}

// ---------- browser

export function maakBrowser(github) {
  const opgeslagen = new Map();
  globalThis.indexedDB = maakIndexedDB();
  globalThis.IDBKeyRange = { bound: (van, tot) => ({ van, tot }) };
  globalThis.localStorage = {
    getItem: k => opgeslagen.get(k) ?? null,
    setItem: (k, v) => opgeslagen.set(k, String(v)),
    removeItem: k => opgeslagen.delete(k),
  };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.addEventListener = () => {};
  globalThis.BroadcastChannel = undefined;
  globalThis.FileReader = class {
    async readAsDataURL(blob) {
      this.result = 'data:;base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
  globalThis.fetch = (...a) => github.fetch(...a);
}
