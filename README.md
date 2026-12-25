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
- Kies een ronde van 10, 20 of 30 woorden. Een kleinere selectie bevat elk woord één keer. Woorden die aan de beurt zijn komen eerst.

### Thema’s

Elk thema is er in het Duits, Frans en Engels. Onder **Woordenlijsten** kun je filteren op taal en zoeken op een thema, categorie of woord in het Nederlands of de vreemde taal. Past je zoekterm bij één categorie in een lijst, dan staat deze bij het zoekresultaat. Zoek bijvoorbeeld op *apotheek*, kies **Frans** en klik bij **Gezondheid & Hulp** op **Oefenen**. Je oefent dan meteen de tien woorden van **Bij de apotheek**. Bij **Categorie** kun je weer **Alle categorieën** kiezen.

| Thema | Wat kun je oefenen? | Kaarten per taal |
| --- | --- | ---: |
| Hotel & Camping | Boeken, kamers, kamperen en problemen melden | 77 |
| Eten & Drinken | Boodschappen, gerechten en bestellen in een restaurant | 44 |
| Reizen & Vervoer | Bus, trein, vliegveld en overstappen | 40 |
| In de stad | Plekken, kruispunten, richtingen en de weg vragen | 40 |
| Winkelen & Betalen | Markt, supermarkt, kleding en afrekenen | 40 |
| Auto & Pech | Onderdelen, verkeer, tanken, laden en pechhulp | 40 |
| Gezondheid & Hulp | Lichaam, dokter, apotheek en noodgevallen | 40 |
| Weer & Natuur | Weerbericht, landschap, planten en dieren | 40 |
| Vakantie & Uitjes | Strand, wandelen in de bergen, fietsen en bezienswaardigheden | 40 |
| Kennismaken & Familie | Begroeten, jezelf voorstellen, familie en gesprekken | 40 |
| School & Vrije tijd | Klas, schoolvakken, hobby’s en sport | 40 |
| Getallen & Tijd | Getallen, weekdagen, maanden, seizoenen en klokkijken | 72 |

### Oefenvormen

| Oefenvorm | Wat doe je? |
| --- | --- |
| **Typen** | Typ de vertaling en kies **Controleer**. |
| **Kaartjes** | Bedenk het antwoord, draai het kaartje om en geef aan of je het wist. |
| **Meerkeuze** | Kies de juiste vertaling door erop te tikken of met de toetsen 1 t/m 4. Bij een kleine lijst krijg je soms minder opties. |
| **Invullen** | Vul het ontbrekende woord in de vertaling in. Bij een los woord krijg je vaak de eerste letter cadeau. Je mag ook de hele vertaling typen. |
| **Luisteren** | Luister naar het woord of de zin in de vreemde taal en typ de Nederlandse vertaling. Na het nakijken zie je ook wat je hoorde. |
| **Dictee** | Typ in de vreemde taal wat je hoort. Bij meerdere vertalingen lees je na afloop de betekenis van de uitgesproken variant. |
| **Gemengd** | De oefenvorm wisselt per woord. Elke beschikbare vorm komt één keer aan bod voordat de volgende reeks begint. |

Met **Luister** hoor je de uitspraak opnieuw en met **Langzaam** op een lager tempo. De app gebruikt de stem van je browser en bewaart geen geluidsbestanden. Welke talen en stemmen beschikbaar zijn, hangt af van je apparaat. Als de browser geen spraak ondersteunt, slaat **Gemengd** de luisteroefeningen over.

De luisteroefeningen gebruiken altijd de vreemde taal van de lijst, ook als je de vertaalrichting omdraait. Bij eigen woordenlijsten is dit de taal van de tweede kolom. Grammaticalijsten bieden **Typen**, **Kaartjes**, **Meerkeuze** en **Gemengd**.

### Fouten oefenen

Boven de oefening staat **Fouten oefenen** met het aantal woorden dat je de laatste twee weken fout had of met een spelfout typte. Eén tik start een ronde met alleen die woorden, de nieuwste fouten eerst. Beantwoord je een woord goed, dan verdwijnt het van de lijst. Net als bij je andere scores kijkt de app naar de gekozen lijst, categorie, richting en oefenvorm. In **Gemengd** krijg je het woord terug in een oefenvorm waarin het fout ging.

Een goed antwoord op een woord dat in dezelfde ronde terugkomt, telt niet mee. Het woord blijft dan op de lijst staan.

### Toets

Kies **Toets** om een hele lijst of één categorie te overhoren, bijvoorbeeld de avond voor een proefwerk. Je typt elk woord één keer, in willekeurige volgorde. Je ziet geen hints en hoort pas aan het eind wat goed en fout was. Alleen als twee woorden dezelfde vraag hebben, vertelt de app welk antwoord bedoeld is. Bij grammatica blijft de uitleg over wat je moet typen staan.

Het cijfer loopt van 1 tot 10: `1 + 9 × punten / aantal woorden`. Een goed antwoord is één punt waard en een kleine spelfout een half punt. Rekent de app een goede vertaling fout, kies dan **Toch goed** in het overzicht. Het cijfer verandert mee. De antwoorden tellen mee voor je voortgang, dus wat je fout had staat daarna onder **Fouten oefenen**.

### Letters met accenten

Typ de gewone letter en druk op de pijltoets ↑. Zo maak je zonder muis van een `a` een `ä` en van een `s` een `ß`. Druk vaker voor andere accenten, bijvoorbeeld `e`, `é`, `è`, `ê` en `ë` in het Frans. Met ↓ ga je een stap terug. De app biedt alleen letters aan die bij de taal van het antwoord horen. De toetsen werken bij alle oefenvormen waarin je typt en bij het bewerken van een lijst. Op een telefoon houd je de letter ingedrukt.

Accenten zijn niet verplicht. `ae`, `oe`, `ue` en `ss` tellen in het Duits ook als goed, en in het Frans mag je accenten weglaten.

### Voortgang

- **Typen**, **Kaartjes**, **Meerkeuze** en **Invullen** delen je voortgang per vertaalrichting. **Dictee** behoudt je vroegere scores voor **Luisteren**. De nieuwe luisteroefening met vertalen heeft een eigen score.
- In **Gemengd** telt elk antwoord mee voor de oefenvorm die je kreeg. Je ziet de resultaten van de gekozen vertaalrichting en de beschikbare luisteroefeningen samen. Een woord is geleerd als je het bij al die onderdelen beheerst.
- De app gebruikt herhaling met tussenpozen. Elk woord zit in een vak. Een goed antwoord op een woord dat aan de beurt is, schuift het één vak op. Het woord komt dan terug na 4 uur, 1 dag, 3 dagen, 1 week, 2 weken, 1 maand en daarna steeds na 2 maanden. Vanaf vak 4 telt het woord als geleerd.
- Een goed antwoord op een woord dat nog niet aan de beurt is, verandert niets aan het vak. Zo schuiven woorden niet maanden vooruit als je dezelfde lijst op één dag vaak oefent.
- Een kleine spelfout, zoals een vergeten umlaut, laat het woord in hetzelfde vak. Typ je een ander woord uit de lijst, zoals *juli* bij *juni*, dan is het antwoord fout. Een fout antwoord zet het terug in vak 1. In beide gevallen is het woord meteen weer aan de beurt.
- Rekent de app een goede vertaling fout, kies dan **Toch goed** (of druk op Tab en Enter). Je antwoord telt dan volledig als goed en het woord komt niet terug in de ronde. De app onthoudt de vertaling niet. Zet haar in een eigen lijst met een `/` achter het antwoord als ze voortaan goed moet zijn.
- Een woord dat je fout of met een spelfout beantwoordt, komt in dezelfde ronde drie kaartjes later nog een keer terug, hooguit twee keer. Die herhalingen tellen niet mee voor je score of je vak.
- De voortgang staat per apparaat en per browser in de lokale opslag, ook voor geïmporteerde lijsten en lesbestanden. Er gaat niets naar GitHub of een server.
- Kies een **Dagdoel** van 10, 20, 50 of 100 antwoorden. Onder de oefening zie je hoeveel je vandaag al hebt gedaan, over alle lijsten samen, en hoeveel dagen op rij je het doel haalde.
- Naast woordenlijsten zijn er grammaticalijsten voor Duits, Frans en Engels. Daar typ je alleen het ontbrekende woord of de werkwoordsvorm, en telt een kleine fout als fout.
- **Voortgang** toont de resultaten van de hele gekozen lijst voor de actieve oefenvorm. De grafiek toont de laatste zeven kalenderdagen. Het slagingspercentage en de tien lastigste woorden gebruiken alle vastgelegde pogingen. Oude scores blijven behouden. Voor eerdere versies zijn geen dagtotalen beschikbaar.

## Woordenlijsten en reservekopieën

Maak een eigen lijst of bewerk een kopie van een standaardlijst. Gebruik `/` tussen gelijkwaardige antwoorden. Bij import kun je de talen en woorden controleren voordat je opslaat.

Voor de woorden van een hoofdstuk uit je lesboek gebruik je **Woorden plakken** onderaan **Woordenlijsten**. Kopieer de tabel uit een document, pdf, spreadsheet of webpagina en plak hem in het vak. Regels als `de hond = the dog` of `de hond - the dog` werken ook. Vul het hoofdstuk in als categorie, bijvoorbeeld *Unit 1*, en kies bij **Toevoegen aan** je bestaande lijst om er een nieuw hoofdstuk aan toe te voegen. Zet het vinkje aan als de vreemde taal in de eerste kolom staat.

CSV ondersteunt komma's en puntkomma's met twee kolommen (woord en vertaling) of drie kolommen (categorie, woord en vertaling). Een voorbeeld met een kopregel staat hieronder.

```csv
categorie;woord;vertaling
Op reis;de trein;der Zug
Op reis;de sleutel;der Schlüssel
```

Je kunt ook een JSON-lijst met `prompt` en `answer` importeren. Zie [hotel-de.json](decks/hotel-de.json) voor het volledige formaat met taalgegevens, categorieën en vaste codes, en [Lesbestanden](#lesbestanden) voor lessen met een boeknaam en omslag.

Download elke eigen lijst via **Woordenlijsten** en exporteer de scores apart via **Voortgang**. Zet op een nieuw apparaat eerst de JSON-lijsten en daarna de scores terug. Bewaar de codes van lijsten en woorden. Een import van een lijst die al bestaat maakt een aparte kopie. Verwijder je de browsergegevens, dan verdwijnen ook de lokaal opgeslagen lijsten en voortgang.

## Lesbestanden

Een lesbestand is een gewone JSON-lijst met een paar extra velden: de naam van het boek en een omslagafbeelding. Zo kun je de woorden van een lesboek, zoals *New Interface*, als losse bestanden op je eigen computer of in je eigen cloudmap bewaren. Ze staan dan niet in deze repository en niet op GitHub. Je zet ze in de app met **Importeren** onder **Woordenlijsten**.

De makkelijkste manier om een lesbestand te maken:

1. Plak de woorden van een unit met **Woorden plakken** of maak een **Nieuwe lijst**.
2. Vul bij het bewerken **Boek of methode** in en kies een **Omslag**, bijvoorbeeld een foto van de voorkant van het boek of de openingspagina van de unit. De app verkleint de afbeelding zelf.
3. Sla de lijst op en download hem met de downloadknop. Het gedownloade bestand is je lesbestand.

Maak je een lesbestand zelf, houd dan deze opbouw aan:

```json
{
  "id": "ni-vwo1-unit-1",
  "title": "Unit 1",
  "book": "New Interface VWO 1",
  "cover": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "fromLang": "nl",
  "toLang": "en",
  "speechLang": "en-GB",
  "items": [
    { "id": "u1-a-001", "category": "Unit 1 · Words A", "prompt": "de school", "answer": "the school" },
    { "id": "u1-a-002", "category": "Unit 1 · Words A", "prompt": "het huiswerk", "answer": "the homework / homework" }
  ]
}
```

| Veld | Verplicht | Uitleg |
| --- | --- | --- |
| `id` | aanbevolen | Vaste code van de les. Gebruik kleine letters, cijfers en streepjes, zonder dubbele punt. Houd hem gelijk, dan passen je geëxporteerde scores er weer bij. |
| `title` | ja | Naam van de les, bijvoorbeeld *Unit 1*. |
| `book` | nee | Naam van het boek of de methode. De app toont hem bij de lijst. |
| `cover` | nee | Omslagafbeelding als data-URL: `data:image/jpeg;base64,` gevolgd door de afbeelding in base64. PNG, JPEG, WebP en GIF zijn toegestaan, tot ongeveer 300 kB. Een link naar een website werkt niet, zodat de les ook offline en privé blijft. |
| `fromLang`, `toLang` | ja | Taalcodes, bijvoorbeeld `nl` en `en`. |
| `speechLang` | nee | Stem voor uitspraak, bijvoorbeeld `en-GB` of `en-US`. |
| `hint` | nee | Korte tip die onder elke vraag staat. |
| `items` | ja | De woorden. Elk woord heeft een `prompt` (Nederlands) en een `answer` (vreemde taal). |
| `items[].id` | aanbevolen | Vaste code per woord, uniek binnen de les. Hieraan hangen je scores. |
| `items[].category` | nee | Onderdeel van de les, bijvoorbeeld *Unit 1 · Words A*. Je kunt in de app per categorie oefenen. |
| `items[].hint` | nee | Hint bij één woord, bijvoorbeeld *niet: to play*. Staat onder het woord als je vanuit het Nederlands oefent. Hebben twee woorden in de lijst dezelfde vraag, dan toont de app zelf met welke letters het bedoelde antwoord begint. |

### Een les op een iPad of telefoon zetten

Met een leslink zet je een eigen lijst op een ander apparaat zonder bestanden te kopiëren.

1. Kies op je computer bij de lijst onder **Woordenlijsten** de deelknop. Je browser deelt de link of kopieert hem.
2. Stuur de link naar de iPad, bijvoorbeeld met AirDrop, Berichten of mail.
3. Tik op de iPad op de link. De app opent met de les. Kies **Lijst opslaan**.

Gebruik je de app vanaf het beginscherm van de iPad, kopieer dan de link en plak hem onder **Woordenlijsten** bij **Plak een leslink**. Een app op het beginscherm bewaart zijn lijsten los van Safari.

De woorden zitten in de link zelf, achter `#les=`. Dat deel van een adres stuurt de browser nooit naar de server, dus de les wordt nergens online opgeslagen of gepubliceerd. Scores blijven op het apparaat waarop geoefend wordt.

Gebruik `/` tussen gelijkwaardige antwoorden. Noem een bestand naar boek en les, bijvoorbeeld `ni-vwo1-unit-1.json`. Een import van een les die al in de app staat maakt een aparte kopie. Wil je een les aanvullen, bewerk dan de lijst in de app en download hem opnieuw.

## Controleren en publiceren

Voer de automatische controles uit met een recente versie van Node.js (vanaf 22). Je hoeft niets te installeren met npm.

```powershell
node --test tests.mjs
```

Dit controleert het nakijken, de herhaling, de woordenlijsten, het importeren en het offline opslaan. De schermen test je apart. Daarvoor heb je Chrome of Edge nodig.

```powershell
node --test tests-ui.mjs
```

De tweede test opent de app in een onzichtbare browser met een leeg profiel, en klikt en typt daarin zoals een gebruiker. Je eigen lijsten en scores blijven buiten schot. Staat je browser op een ongewone plek, zet het pad dan in de omgevingsvariabele `CHROME_PATH`. De aansturing van de browser staat in `tests-browser.mjs`.

Publiceer de app als statische bestanden via HTTPS. Neem `index.html`, `app.js`, `trainer.js`, `data.js`, `sw.js`, `manifest.json`, `icons.svg`, `logo.svg`, `landscape.svg`, `decks.json` en de map `decks/` mee. Verhoog bij wijzigingen de versie van `CACHE_NAME` in `sw.js` en voeg nieuwe appbestanden toe aan `SHELL`. De serviceworker leest de namen van de woordenlijsten uit `decks.json`.
