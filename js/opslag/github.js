// Toegang tot één GitHub-repository via de REST-API.

const API = 'https://api.github.com';

export class GithubFout extends Error {
  constructor(status, tekst) {
    super(tekst);
    this.status = status;
  }
}

const UITLEG = {
  401: 'de toegangssleutel is verlopen of onjuist',
  403: 'GitHub weigert: de sleutel mag niet schrijven, of er zijn te veel verzoeken',
  404: 'de repository is niet gevonden, of de sleutel heeft er geen toegang toe',
  429: 'er zijn te veel verzoeken, probeer het later opnieuw',
};

/** Fouten waarbij doorgaan met andere bestanden geen zin heeft. */
export const isAlgemeneFout = e => !(e instanceof GithubFout) || [0, 401, 403, 429].includes(e.status);
/** Fouten die vanzelf over kunnen gaan. */
export const isTijdelijk = e =>
  e instanceof GithubFout && (e.status === 0 || e.status === 429 || e.status >= 500);

export function maakGithub(repo, sleutel) {
  /** mag: statuscodes die geen fout zijn. als: 'json', 'tekst' of 'blob' voor de inhoud. */
  async function verzoek(pad, { method = 'GET', body, als = 'json', ruw = false, mag = [] } = {}) {
    let antwoord;
    let inhoud;
    try {
      antwoord = await fetch(`${API}/repos/${repo}${pad}`, {
        method,
        cache: 'no-store',
        signal: AbortSignal.timeout(120_000),
        headers: {
          Authorization: 'Bearer ' + sleutel,
          Accept: ruw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body && JSON.stringify(body),
      });
      if (antwoord.ok) inhoud = await (als === 'blob' ? antwoord.blob() : antwoord.text());
    } catch {
      throw new GithubFout(0, 'geen verbinding');
    }
    if (antwoord.ok) {
      return { status: antwoord.status, inhoud: als === 'json' && inhoud ? JSON.parse(inhoud) : inhoud };
    }
    if (mag.includes(antwoord.status)) return { status: antwoord.status, inhoud: null };
    throw new GithubFout(antwoord.status, UITLEG[antwoord.status] || `GitHub gaf fout ${antwoord.status}`);
  }

  return {
    repo,
    gegevens: async () => (await verzoek('')).inhoud,
    /** Pad -> sha van alle bestanden. Een lege repository geeft een lege lijst. */
    async bestanden(branch) {
      const { inhoud } = await verzoek(`/git/trees/${encodeURIComponent(branch)}?recursive=1`, {
        mag: [404, 409],
      });
      if (!inhoud) return new Map();
      if (inhoud.truncated) throw Error('de repository is te groot om op te halen');
      return new Map(inhoud.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
    },
    sha: async pad => (await verzoek('/contents/' + pad, { mag: [404] })).inhoud?.sha ?? null,
    leesVersie: async sha => (await verzoek('/git/blobs/' + sha, { ruw: true, als: 'tekst' })).inhoud,
    leesBestand: async pad => (await verzoek('/contents/' + pad, { ruw: true, als: 'blob' })).inhoud,
    schrijf: (pad, content, sha, message) =>
      verzoek('/contents/' + pad, {
        method: 'PUT',
        body: { message, content, ...(sha ? { sha } : {}) },
        mag: [404, 409, 422],
      }),
    verwijder: (pad, sha, message) =>
      verzoek('/contents/' + pad, { method: 'DELETE', body: { message, sha }, mag: [404, 409, 422] }),
  };
}
