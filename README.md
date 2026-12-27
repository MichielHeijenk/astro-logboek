# Astro-logboek

Een persoonlijk logboek voor foto's van de Seestar S50. Het draait volledig in de browser, werkt ook zonder internet en bewaart gegevens in een eigen, private GitHub-repository.

- **Hemelkaart:** draaibare planisfeer met je foto's op hun plek aan de hemel
- **Nachtplan:** of het helder genoeg wordt, en de beste doelen per nacht met cijfer en telescoopinstellingen. Je eigen lijst toont per object de eerstvolgende goede nacht
- **Logboek:** bewerkte foto's naast het origineel, met gegevens uit de FITS-header
- **Voortgang:** alle 110 Messier-objecten, andere objecten, belichtingsdoelen en uren per maand

## Installeren

1. Zet deze bestanden in een **openbare** repository, bijvoorbeeld `astro-logboek`. Er staan geen persoonlijke gegevens in.
2. Ga naar *Settings > Pages*, kies *Deploy from a branch*, branch `main`, map `/ (root)`. Na een paar minuten staat de app op `https://<gebruikersnaam>.github.io/astro-logboek/`.
3. Maak een tweede, **private** repository `astro-data`. Die mag leeg blijven.
4. Maak via *Settings > Developer settings > Personal access tokens > Fine-grained tokens* een sleutel. Kies *Only select repositories* met alleen `astro-data`, en geef *Contents* de rechten *Read and write*.
5. Open de app, ga naar *Beheer* en vul `<gebruikersnaam>/astro-data` en de sleutel in. Herhaal dit op elk apparaat.

Zet de sleutel nooit in een bestand in de repository. Raak je een apparaat kwijt, trek de sleutel dan in op GitHub.

## Hoe het werkt

| Bestand | Taak |
|---|---|
| `catalogus.js` | Messier-objecten, andere doelen en sterrenbeelden |
| `sterrenkunde.js` | stand van zon, maan en objecten |
| `fits.js` | FITS- en TIFF-bestanden lezen, automatische stretch |
| `advies.js` | telescoopinstellingen en cijfer per nacht |
| `weer.js` | verwachting van Open-Meteo (KNMI en drie andere modellen) en oordeel per nacht |
| (instelling) | eigen horizon: importeer `{"horizon": [graden per richting vanaf noord]}` |
| `nachtstand.js` | rood scherm voor bij de telescoop |
| `opslag.js` | IndexedDB en synchronisatie met de GitHub API |
| `app.js` | schermen en bediening |
| `sw.js` | app beschikbaar zonder internet |
| `scripts/seestar_scan.py` | map met FITS-bestanden naar SQLite en JSON |

Wijzigingen komen eerst in IndexedDB en in een wachtrij, en gaan daarna naar GitHub. Bij een conflict wint de laatst verstuurde wijziging. De geschiedenis van alle wijzigingen blijft in Git staan.

Lokaal draaien: `python -m http.server` in deze map en open `http://localhost:8000`.
