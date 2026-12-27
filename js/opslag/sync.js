// Houdt de browser en een privérepository gelijk.
//   data/<verzameling>/<id>.json   en   foto/<id>.jpg
// Wijzigingen staan eerst in de rij en gaan daarna naar GitHub. Bij een conflict wint de laatst verstuurde.

import { lees, leesAlles, sleutels, transactie } from './db.js';
import { GithubFout, isAlgemeneFout, isTijdelijk, maakGithub } from './github.js';

const DATAPAD = /^data\/[\w-]+\/[\w-]+\.json$/;
export const dataPad = doc => `data/${doc}.json`;
export const fotoPad = id => `foto/${id}.jpg`;
const docVan = pad => pad.slice('data/'.length, -'.json'.length);
const fotoVan = pad => pad.slice('foto/'.length, -'.jpg'.length);

export const instelling = {
  get repo() {
    return localStorage.getItem('gh-repo') || '';
  },
  get sleutel() {
    return localStorage.getItem('gh-token') || '';
  },
  /** Repository waar de bekende versies (sha) en de rij bij horen, ook na loskoppelen. */
  get laatste() {
    return localStorage.getItem('gh-laatste') || '';
  },
};
if (instelling.repo && !instelling.laatste) localStorage.setItem('gh-laatste', instelling.repo);

let teller = 0;
/** Uniek kenmerk, zodat een nieuwere wijziging niet samen met een oude uit de rij verdwijnt. */
export const rijItem = op => ({ op, s: `${Date.now()}-${++teller}-${Math.random().toString(36).slice(2)}` });

export const gekoppeld = () => !!instelling.repo;
export const client = () => maakGithub(instelling.repo, instelling.sleutel);

let bijStatus = () => {};
let bijWijziging = () => {};
export function startSync(luisteraars) {
  ({ bijStatus, bijWijziging } = luisteraars);
  if (gekoppeld()) syncStraks(300);
  else bijStatus({ tekst: 'Nog niet gekoppeld: je logboek staat alleen op dit apparaat.' });
  addEventListener('online', () => syncStraks(500));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncStraks(500);
  });
}

// ---------- ophalen

async function haalOp(gh) {
  const { default_branch } = await gh.gegevens();
  const bestanden = await gh.bestanden(default_branch);
  const bekend = await leesAlles('sha');
  const wachtend = await leesAlles('rij');
  let veranderd = false;

  for (const [pad, sha] of bestanden) {
    if (!DATAPAD.test(pad) || bekend.get(pad) === sha || wachtend.has(pad)) continue;
    let data;
    try {
      data = JSON.parse(await gh.leesVersie(sha));
    } catch (e) {
      if (e instanceof GithubFout) throw e;
      continue; // een kapot bestand houdt de rest niet tegen
    }
    veranderd = (await bewaarVanGithub(pad, sha, data)) || veranderd;
  }
  for (const pad of bekend.keys()) {
    if (!pad.startsWith('data/') || bestanden.has(pad)) continue;
    veranderd = (await wisVanGithub(pad)) || veranderd;
  }
  if (veranderd) bijWijziging();
}

// Beide controleren de rij binnen dezelfde transactie: een wijziging van zojuist gaat altijd voor.
const bewaarVanGithub = (pad, sha, data) =>
  transactie(['docs', 'sha', 'rij'], 'readwrite', (vak, geef) => {
    const wacht = vak('rij').get(pad);
    wacht.onsuccess = () => {
      if (wacht.result) return;
      vak('docs').put(data, docVan(pad));
      vak('sha').put(sha, pad);
      geef(true);
    };
  });

const wisVanGithub = pad =>
  transactie(['docs', 'sha', 'rij'], 'readwrite', (vak, geef) => {
    const wacht = vak('rij').get(pad);
    wacht.onsuccess = () => {
      vak('sha').delete(pad);
      if (wacht.result) return;
      vak('docs').delete(docVan(pad));
      geef(true);
    };
  });

// ---------- versturen

const alsBase64 = blob =>
  new Promise((klaar, mislukt) => {
    const lezer = new FileReader();
    lezer.onload = () => klaar(lezer.result.split(',')[1] || '');
    lezer.onerror = () => mislukt(Error('het bestand is niet leesbaar'));
    lezer.readAsDataURL(blob);
  });

/** Uit de rij halen, tenzij er intussen iets nieuws is bewaard. */
const afgehandeld = (pad, item, sha) =>
  transactie(['rij', 'sha'], 'readwrite', vak => {
    if (sha) vak('sha').put(sha, pad);
    else vak('sha').delete(pad);
    const nu = vak('rij').get(pad);
    nu.onsuccess = () => {
      if (nu.result?.s === item.s) vak('rij').delete(pad);
    };
  });

async function verstuur(gh, pad, item) {
  const isFoto = pad.startsWith('foto/');
  const naam = isFoto ? fotoVan(pad) : docVan(pad);
  let sha = (await lees('sha', pad)) ?? null;
  let inhoud;
  if (item.op === 'put') {
    const waarde = await lees(isFoto ? 'blobs' : 'docs', naam);
    if (waarde === undefined) return afgehandeld(pad, item, sha);
    inhoud = await alsBase64(isFoto ? waarde : new Blob([JSON.stringify(waarde, null, 1)]));
  }
  for (let poging = 0; poging < 4; poging++) {
    if (item.op === 'del') {
      sha ??= await gh.sha(pad);
      if (!sha) return afgehandeld(pad, item, null);
    }
    const { status, inhoud: antwoord } =
      item.op === 'del'
        ? await gh.verwijder(pad, sha, 'Verwijder ' + naam)
        : await gh.schrijf(pad, inhoud, sha, 'Bewaar ' + naam);
    if (status < 300) return afgehandeld(pad, item, item.op === 'del' ? null : antwoord.content.sha);
    if (status === 404) {
      if (item.op === 'del') return afgehandeld(pad, item, null);
      throw new GithubFout(403, 'de sleutel mag niet schrijven in deze repository');
    }
    // 409 of 422: een andere versie is ons voor geweest; opnieuw met de versie die er nu staat
    await new Promise(verder => setTimeout(verder, 400 * poging));
    sha = await gh.sha(pad);
  }
  throw Error(`${naam} wordt door GitHub niet aangenomen`);
}

async function verstuurRij(gh) {
  // foto's eerst, zodat een ander apparaat nooit een opname zonder foto ophaalt
  const rij = [...(await leesAlles('rij'))].sort(([a], [b]) => b.startsWith('foto/') - a.startsWith('foto/'));
  const mislukt = [];
  for (const [i, [pad, item]] of rij.entries()) {
    if (rij.length > 1) bijStatus({ tekst: `Bezig met gelijkzetten, ${i + 1} van ${rij.length}` });
    try {
      await verstuur(gh, pad, item);
    } catch (e) {
      if (e instanceof GithubFout && (isAlgemeneFout(e) || e.status >= 500)) throw e;
      mislukt.push(e);
    }
  }
  return mislukt;
}

// ---------- wanneer

let bezig = null;
let nogEens = false;
let mislukkingen = 0;
let klok;

export function syncStraks(ms = 1200) {
  if (!gekoppeld()) return;
  clearTimeout(klok);
  klok = setTimeout(() => sync(), ms);
}
/** Na een storing vanzelf opnieuw, met oplopende wachttijd tot een kwartier. */
const probeerLater = () => syncStraks(Math.min(900_000, 15_000 * 2 ** mislukkingen++));

/** Zet gelijk. Mislukt nooit met een fout; de uitkomst staat in de status. */
export function sync() {
  if (!gekoppeld()) return Promise.resolve();
  if (bezig) {
    nogEens = true;
    return bezig;
  }
  const werk = navigator.locks ? () => navigator.locks.request('astro-sync', ronde) : ronde;
  bezig = werk().finally(() => {
    bezig = null;
    if (nogEens) {
      nogEens = false;
      syncStraks();
    }
  });
  return bezig;
}

async function ronde() {
  try {
    bijStatus({ tekst: 'Bezig met gelijkzetten' });
    const gh = client();
    await haalOp(gh);
    const mislukt = await verstuurRij(gh);
    if (mislukt.length) {
      const aantal = mislukt.length === 1 ? '1 wijziging is' : `${mislukt.length} wijzigingen zijn`;
      bijStatus({
        tekst: `${aantal} niet verstuurd: ${mislukt[0].message}. De rest staat in GitHub.`,
        fout: true,
      });
      return probeerLater();
    }
    mislukkingen = 0;
    const tijd = new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
    bijStatus({ tekst: 'Alles staat veilig in GitHub, laatst gelijkgezet om ' + tijd, klaar: true });
  } catch (e) {
    const over = (await sleutels('rij').catch(() => [])).length;
    const wacht =
      over === 1 ? ' 1 wijziging wacht op dit apparaat.' : ` ${over} wijzigingen wachten op dit apparaat.`;
    if (e.status === 0) {
      bijStatus({ tekst: `Geen verbinding.${over ? wacht : ''} Je kunt gewoon doorwerken.` });
    } else {
      bijStatus({
        tekst: 'Gelijkzetten is niet gelukt: ' + e.message,
        fout: true,
        sleutelFout: e.status === 401,
      });
    }
    if (isTijdelijk(e)) probeerLater();
  }
}

// ---------- koppelen

/**
 * Koppelt een repository. Dezelfde repository als de vorige keer (bijvoorbeeld met een nieuwe sleutel)
 * gaat gewoon verder waar hij was. Bij een andere repository wordt eerst vergeleken wat daar al staat.
 */
export async function koppel(repo, sleutel) {
  const gh = maakGithub(repo, sleutel);
  const info = await gh.gegevens();
  if (!info.private) {
    throw Error("deze repository is openbaar. Maak hem privé, want je locatie en foto's komen erin");
  }
  if (!(await gh.sha('logboek.json'))) {
    const { status } = await gh.schrijf('logboek.json', btoa('{"versie":1}'), null, 'Start astro-logboek');
    if (status >= 300) throw Error('de sleutel mag niet schrijven. Zet Contents op Read and write');
  }
  if (repo !== instelling.laatste) await vergelijk(gh, info.default_branch);
  localStorage.setItem('gh-laatste', repo);
  localStorage.setItem('gh-repo', repo);
  localStorage.setItem('gh-token', sleutel);
  mislukkingen = 0;
  navigator.storage?.persist?.();
  sync();
}

export function ontkoppel() {
  localStorage.removeItem('gh-repo');
  localStorage.removeItem('gh-token');
  clearTimeout(klok);
  bijStatus({ tekst: 'Losgekoppeld. Je gegevens staan nog op dit apparaat en in GitHub.' });
}

/** Eerste keer met deze repository: alleen versturen wat daar ontbreekt of hier nieuwer is. */
async function vergelijk(gh, branch) {
  const daar = await gh.bestanden(branch);
  const docs = await leesAlles('docs');
  const fotos = await sleutels('blobs');
  const nieuwer = new Map();
  const vanDaar = new Map();
  for (const [doc, hier] of docs) {
    const sha = daar.get(dataPad(doc));
    if (!sha) continue;
    try {
      const ander = JSON.parse(await gh.leesVersie(sha));
      if ((hier.bijgewerkt || 0) > (ander.bijgewerkt || 0)) nieuwer.set(doc, sha);
      else vanDaar.set(doc, [sha, ander]);
    } catch (e) {
      if (e instanceof GithubFout) throw e;
      nieuwer.set(doc, sha); // onleesbaar in GitHub: de versie van hier herstelt het
    }
  }
  await transactie(['docs', 'sha', 'rij'], 'readwrite', vak => {
    vak('sha').clear();
    vak('rij').clear();
    for (const doc of docs.keys()) {
      const pad = dataPad(doc);
      if (vanDaar.has(doc)) {
        const [sha, ander] = vanDaar.get(doc);
        vak('docs').put(ander, doc);
        vak('sha').put(sha, pad);
      } else {
        if (nieuwer.has(doc)) vak('sha').put(nieuwer.get(doc), pad);
        vak('rij').put(rijItem('put'), pad);
      }
    }
    for (const id of fotos) if (!daar.has(fotoPad(id))) vak('rij').put(rijItem('put'), fotoPad(id));
  });
  bijWijziging();
}
