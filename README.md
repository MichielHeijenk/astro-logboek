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

Verloopt je sleutel, maak dan een nieuwe en kies *Beheer > Sleutel vervangen*. Wat nog niet verstuurd was, gaat daarna alsnog mee.

## Hoe het werkt

Gewone JavaScript-modules, zonder framework en zonder bouwstap: wat in deze map staat, is wat de browser laadt.

| Map | Taak |
|---|---|
| `js/main.js`, `js/updates.js` | opstarten, navigatie, nieuwe versies |
| `js/basis/` | hulpjes voor pagina, tekst en slepen/zoomen; `acties.js` laat schermen elkaar openen |
| `js/hemel/` | catalogus, objectnamen, stand van zon, maan en objecten |
| `js/plan/` | weer, cijfers, instellingen, avondplanning; `telescoop.js` beschrijft het toestel |
| `js/beeld/` | FITS, TIFF en foto's lezen en verkleinen |
| `js/opslag/` | IndexedDB (`db.js`), GitHub-API (`github.js`), gelijkzetten (`sync.js`), en wat de rest gebruikt (`opslag.js`) |
| `js/model/` | het record van een opname, gedeelde staat, reservekopie |
| `js/schermen/` | een bestand per scherm of venster |
| `sw.js` | app beschikbaar zonder internet |
| `scripts/seestar_scan.py` | map met FITS-bestanden naar SQLite en JSON |

Wijzigingen komen eerst in IndexedDB en in een wachtrij, en gaan daarna naar GitHub. Bij een conflict wint de laatst verstuurde wijziging. De geschiedenis van alle wijzigingen blijft in Git staan.

Een eigen horizon importeer je bij Beheer als `{"horizon": [graden per richting, vanaf noord met de klok mee]}`.

## Ontwikkelen

- **Lokaal draaien:** `python -m http.server` in deze map en open `http://localhost:8000`.
- **Testen:** `node --test` (Node 22 of nieuwer, geen pakketten nodig). De opslag wordt getest tegen een nagemaakte GitHub.
- **Publiceren:** `python scripts/versie.py`, daarna committen en pushen. Dat script hoogt de versie op en werkt de bestandslijst in `sw.js` bij; zonder die stap merken apparaten de wijziging niet op.

### Uitbreiden

- **Nieuw scherm:** een bestand in `js/schermen/` dat zich aanmeldt met `bijVerandering()`, een sectie in `index.html` en een regel in `main.js`.
- **Nieuw object:** een regel in `js/hemel/catalogus.js`. Een object dat beweegt krijgt een functie `positie(tijd)`; de berekeningen houden daar rekening mee.
- **Andere telescoop:** een profiel in `js/plan/telescoop.js`.
- **Nieuw veld bij een opname:** voeg het toe in `js/model/opname.js` en maak het optioneel. Oude records worden niet omgezet, en onbekende velden blijven bewaard.
- **Vaste namen:** de database `astro-logboek`, de vakken daarin, de sleutels in localStorage en de paden in de datarepository. Daar staan bestaande gegevens onder.
