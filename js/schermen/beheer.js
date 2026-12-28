// Scherm "Beheer": koppeling met GitHub, horizon, locatie en reservekopieën.

import { $, meldFout, melding, svg, toast } from '../basis/dom.js';
import { datumSleutel } from '../basis/tekst.js';
import { obstakelHoogte } from '../hemel/sterrenkunde.js';
import { alsCsv, alsJson, importeer, maakReservekopie } from '../model/reservekopie.js';
import { bijVerandering, staat } from '../model/staat.js';
import { bewaar, vergeetMislukteFotos, verwijder } from '../opslag/opslag.js';
import { gekoppeld, instelling, koppel, ontkoppel, sync } from '../opslag/sync.js';
import { instellingen } from '../plan/nachten.js';
import { VERSIE } from '../versie.js';

// ---------- GitHub

let sleutelVervangen = false;

export function toonSyncStatus({ tekst, fout = false, sleutelFout = false }) {
  const stand = $('#gh-stand');
  stand.textContent = tekst;
  stand.className = fout ? 'let' : 'zacht';
  melding(
    sleutelFout
      ? 'Je toegangssleutel werkt niet meer. Vervang hem bij Beheer; je wijzigingen blijven bewaard.'
      : '',
    'sleutel',
  );
}

function toonKoppeling() {
  const metVelden = !gekoppeld() || sleutelVervangen;
  $('#gh-velden').hidden = !metVelden;
  $('#gh-actief').hidden = metVelden;
  $('#gh-naam').textContent = instelling.repo;
  $('#gh-koppel').textContent = sleutelVervangen ? 'Nieuwe sleutel bewaren' : 'Koppelen';
  $('#gh-terug').hidden = !sleutelVervangen;
}

$('#gh-form').onsubmit = async e => {
  e.preventDefault();
  const repo = $('#gh-repo')
    .value.trim()
    .replace(/^https:\/\/github\.com\//, '')
    .replace(/(\.git)?\/?$/, '');
  const sleutel = $('#gh-token').value.trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !sleutel) {
    return toonSyncStatus({
      tekst: 'Vul de repository in als gebruikersnaam/naam, en de toegangssleutel.',
      fout: true,
    });
  }
  const knop = $('#gh-koppel');
  knop.disabled = true;
  toonSyncStatus({ tekst: 'Koppeling wordt gecontroleerd' });
  try {
    await koppel(repo, sleutel);
    $('#gh-token').value = '';
    sleutelVervangen = false;
    vergeetMislukteFotos();
    toonKoppeling();
  } catch (fout) {
    toonSyncStatus({ tekst: 'Koppelen is niet gelukt: ' + fout.message, fout: true });
  } finally {
    knop.disabled = false;
  }
};
$('#gh-nu').onclick = () => {
  vergeetMislukteFotos();
  sync();
};
$('#gh-sleutel').onclick = () => {
  sleutelVervangen = true;
  $('#gh-repo').value = instelling.repo;
  toonKoppeling();
  $('#gh-token').focus();
};
$('#gh-terug').onclick = () => {
  sleutelVervangen = false;
  toonKoppeling();
};
$('#gh-los').onclick = () => {
  ontkoppel();
  $('#gh-repo').value = instelling.laatste;
  toonKoppeling();
};

// ---------- horizon

function toonHorizon() {
  const { horizon } = staat.plek;
  $('#h-leeg').hidden = !!horizon;
  $('#h-vak').hidden = !horizon;
  if (!horizon) return;
  const LINKS = 50;
  const RECHTS = 720;
  const y = graden => 150 - graden * 2.6;
  const x = deel => LINKS + deel * (RECHTS - LINKS);
  const lijnen = [0, 25, 50].flatMap(h => [
    svg('line', { x1: LINKS, x2: RECHTS, y1: y(h), y2: y(h), stroke: 'var(--lijn)' }),
    svg('text', { x: 0, y: y(h) + 5, fill: 'var(--zacht)', 'font-size': 22 }, h + '°'),
  ]);
  const punten = Array.from(
    { length: 181 },
    (_, i) => `${x(i / 180)},${y(Math.min(57, obstakelHoogte(i * 2, horizon)))}`,
  );
  const namen = ['Noord', 'Oost', 'Zuid', 'West', 'Noord'].map((naam, i) =>
    svg(
      'text',
      {
        x: x(i / 4),
        y: 176,
        fill: 'var(--ink)',
        'font-size': 22,
        'text-anchor': ['start', 'middle', 'middle', 'middle', 'end'][i],
      },
      naam,
    ),
  );
  const vlak = svg('polygon', {
    points: [`${LINKS},150`, ...punten, `${RECHTS},150`].join(' '),
    fill: 'var(--blauw)',
    'fill-opacity': 0.5,
  });
  $('#h-grafiek').replaceChildren(...lijnen, vlak, ...namen);
}

$('#h-weg').onclick = async () => {
  const graden = staat.plek.horizon;
  try {
    await verwijder('instellingen/horizon');
    toast('Horizon verwijderd', { actie: () => bewaar('instellingen/horizon', { graden }).catch(meldFout) });
  } catch (e) {
    meldFout(e);
  }
};

// ---------- locatie

let getoondePlek = '';
function toonPlek() {
  // niet overschrijven wat iemand aan het typen is
  const { naam, lat, lon } = staat.plek;
  const sleutel = JSON.stringify([naam, lat, lon]);
  if (sleutel === getoondePlek) return;
  getoondePlek = sleutel;
  $('#i-naam').value = naam;
  $('#i-lat').value = lat;
  $('#i-lon').value = lon;
}
$('#instel').onsubmit = async e => {
  e.preventDefault();
  try {
    await bewaar('instellingen/locatie', {
      naam: $('#i-naam').value.trim(),
      lat: +$('#i-lat').value,
      lon: +$('#i-lon').value,
    });
    toast('Locatie bewaard');
  } catch (fout) {
    meldFout(fout);
  }
};

$('#p-stand').value = instellingen.equatoriaal ? 'eq' : 'az';
$('#p-stand').onchange = e => {
  instellingen.equatoriaal = e.target.value === 'eq';
  toast('Opstelling bewaard');
};

// ---------- meenemen en terugzetten

function download(naam, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = naam;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

$('#e-json').onclick = () => download('astro-logboek.json', alsJson());
$('#e-csv').onclick = () => download('astro-logboek.csv', alsCsv());
$('#e-vol').onclick = async e => {
  const knop = e.currentTarget;
  const tekst = knop.textContent;
  const dag = datumSleutel(Date.now());
  knop.disabled = true;
  try {
    const { delen, gemist } = await maakReservekopie({
      voortgang: (i, n) => (knop.textContent = `Foto ${i} van ${n}`),
      lever: (blob, deel) =>
        download(`astro-reservekopie-${dag}${deel > 1 ? '-deel' + deel : ''}.json`, blob),
    });
    if (gemist) toast(`Let op: ${gemist} foto's konden niet worden meegenomen`);
    else
      toast(
        delen > 1
          ? `Reservekopie gemaakt in ${delen} bestanden. Bewaar ze allemaal.`
          : 'Reservekopie gemaakt',
      );
  } catch (fout) {
    meldFout(fout);
  } finally {
    knop.disabled = false;
    knop.textContent = tekst;
  }
};

$('#i-json').onclick = () => $('#i-file').click();
$('#i-file').onchange = async e => {
  const bestanden = [...e.target.files];
  e.target.value = '';
  const knop = $('#i-json');
  const tekst = knop.textContent;
  knop.disabled = true;
  const som = { nieuw: 0, fotos: 0, mislukt: 0 };
  let bekend = 0;
  try {
    for (const bestand of bestanden) {
      const uitkomst = await importeer(await bestand.text(), (i, n) => (knop.textContent = `${i} van ${n}`));
      if (uitkomst.alleenHorizon) return toast('Horizon bewaard');
      for (const k in som) som[k] += uitkomst[k];
      // de delen van één reservekopie bevatten dezelfde opnames: tel die niet dubbel
      bekend = Math.max(bekend, uitkomst.overgeslagen);
    }
    if (!bestanden.length) return;
    const delen = [
      `${som.nieuw} geïmporteerd`,
      `${bekend} overgeslagen`,
      som.fotos && `${som.fotos} ${som.fotos === 1 ? 'foto' : "foto's"} teruggezet`,
      som.mislukt && `${som.mislukt} niet leesbaar`,
    ];
    toast(delen.filter(Boolean).join(', '));
  } catch (x) {
    meldFout(x instanceof SyntaxError ? Error('dit is geen geldig JSON-bestand') : x);
  } finally {
    knop.disabled = false;
    knop.textContent = tekst;
  }
};

toonKoppeling();
$('#versie').textContent = `Versie ${VERSIE}`;
bijVerandering(() => {
  toonPlek();
  if (staat.scherm === 'beheer') toonHorizon();
});
