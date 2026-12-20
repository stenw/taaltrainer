# TaalTrainer

Oefen Duitse, Franse en Engelse woorden met Nederlandse vertalingen. De app werkt met gewone HTML, CSS en JavaScript. Er is geen buildstap of account nodig.

## Lokaal starten

Voer in deze map het volgende commando uit.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open [TaalTrainer](http://127.0.0.1:8000/) in je browser. Gebruik bij volgende bezoeken hetzelfde adres, dezelfde poort en hetzelfde browserprofiel om je eigen lijsten en scores terug te zien. Je kunt de server stoppen met Ctrl+C.

Voor offline oefenen laad je de app eerst met verbinding. Wacht tot **Offline beschikbaar** verschijnt. Alle standaardlijsten zijn dan opgeslagen. Welke stemmen je offline kunt gebruiken, hangt af van je apparaat.

## Oefenen

- Kies bovenaan de woordenlijst. De knop **Vertaalrichting** wisselt de vraag- en antwoordtaal om. Op een telefoon vind je de instellingen onder de balk met de taalcodes.
- Kies typen of kaartjes en een ronde van 10, 20 of 30 woorden. Een kleinere selectie bevat elk woord één keer. Woorden die aan de beurt zijn komen eerst.
- Een goed antwoord schuift het woord één vak op. De herhaaltermijnen zijn 4 uur, 1 dag, 3 dagen en 7 dagen. Vanaf vak 4 telt het woord als geleerd.
- Een kleine spelfout laat het woord in hetzelfde vak. Een fout antwoord zet het terug in vak 1. In beide gevallen kun je het woord direct opnieuw oefenen na de ronde.
- Kies een **Dagdoel** van 10, 20, 50 of 100 antwoorden. Onder de oefening zie je hoeveel je vandaag al hebt gedaan, over alle lijsten samen, en hoeveel dagen op rij je het doel haalde.
- Naast woordenlijsten zijn er grammaticalijsten voor Duits, Frans en Engels. Daar typ je alleen het ontbrekende woord of de werkwoordsvorm, en telt een kleine fout als fout.
- **Voortgang** toont de resultaten van de hele gekozen lijst in één richting. De grafiek toont de laatste zeven kalenderdagen. Het slagingspercentage en de tien lastigste woorden gebruiken alle vastgelegde pogingen. Oude scores blijven behouden. Voor eerdere versies zijn geen dagtotalen beschikbaar.

## Woordenlijsten en reservekopieën

Maak een eigen lijst of bewerk een kopie van een standaardlijst. Gebruik `/` tussen gelijkwaardige antwoorden. Bij import kun je de talen en woorden controleren voordat je opslaat.

Voor de woorden van een hoofdstuk uit je lesboek gebruik je **Woorden plakken** onderaan **Woordenlijsten**. Kopieer de tabel uit een document, pdf, spreadsheet of webpagina en plak hem in het vak. Regels als `de hond = the dog` of `de hond - the dog` werken ook. Vul het hoofdstuk in als categorie, bijvoorbeeld *Unit 1*, en kies bij **Toevoegen aan** je bestaande lijst om er een nieuw hoofdstuk aan toe te voegen. Zet het vinkje aan als de vreemde taal in de eerste kolom staat.

CSV ondersteunt komma's en puntkomma's met twee kolommen (woord en vertaling) of drie kolommen (categorie, woord en vertaling). Een voorbeeld met een kopregel staat hieronder.

```csv
categorie;woord;vertaling
Op reis;de trein;der Zug
Op reis;de sleutel;der Schlüssel
```

Je kunt ook een JSON-lijst met `prompt` en `answer` importeren. Zie [hotel-de.json](decks/hotel-de.json) voor het volledige formaat met taalgegevens, categorieën en vaste codes.

Download elke eigen lijst via **Woordenlijsten** en exporteer de scores apart via **Voortgang**. Zet op een nieuw apparaat eerst de JSON-lijsten en daarna de scores terug. Bewaar de codes van lijsten en woorden. Een import van een lijst die al bestaat maakt een aparte kopie. Verwijder je de browsergegevens, dan verdwijnen ook de lokaal opgeslagen lijsten en voortgang.

## Controleren en publiceren

Voer de automatische controles uit met een recente versie van Node.js (getest met 24).

```powershell
node --test tests.mjs
```

Publiceer de app als statische bestanden via HTTPS. Neem `index.html`, `app.js`, `trainer.js`, `data.js`, `sw.js`, `manifest.json`, `icons.svg`, `logo.svg`, `landscape.svg`, `decks.json` en de map `decks/` mee. Verhoog bij wijzigingen de versie van `CACHE_NAME` in `sw.js` en voeg nieuwe appbestanden toe aan `SHELL`. De serviceworker leest de namen van de woordenlijsten uit `decks.json`.
