# Betosoft Academy

Leerplatform voor de betonsector: inschrijvingen, toegangsrechten, versies per module, ondernemingen met eigen beheerder, verlengingen.
De naam is overal **Betosoft Academy** (niet "Academie"), ook in lopende tekst ("de academy"). Technische namen blijven wel zoals ze zijn:
`cursus-academie.js`, `window.ACADEMIE*`, de kop `x-academie`, de cookie `academie_sessie` en de sleutel `academie-thema`
(de opgeslagen cursusapps verwijzen ernaar, en een andere cookienaam zou iedereen afmelden).
Netlify (`betosoft-academy`, statische pagina's + functies in Frankfurt) en Neon (project `betosoft-academy`, databank `academy`, Frankfurt).

## Pagina's
| Pad | Voor wie | Wat |
|---|---|---|
| `/aanvragen/` | publiek | Inschrijven als persoon (eventueel met factuur op een bedrijf) of als onderneming |
| `/aanmelden/` | iedereen | Aanmelden met gebruikersnaam of e-mail + wachtwoord |
| `/welkom/?t=…` | nieuwe gebruiker | Wachtwoord kiezen via uitnodigingslink (14 dagen geldig, één keer) |
| `/beheer/` | superadmin, beheerder | Aanvragen, toegangsrechten, ondernemingen, cursisten, leerlijn, cursussen (startpagina: niet tonen, in voorbereiding, inschrijven mogelijk), versies, instellingen, logboek |
| `/centrale/` | beheerder van een onderneming of locatie | Overzicht, medewerkers (met eigen login), leerlijn, scorebord, opleidingen, locaties |
| `/` | publiek | Startpagina: cursussen (uit `public/cursussen.js`, welke en hoe uit de databank) met prijs en demo, werkwijze, ondernemingen, voorwaarden |
| `/prijzen/` | publiek | Alle prijzen: abonnement, per cursus (volledig, niveaus, losse modules), ondernemingen, voorwaarden |
| `/demo/<CODE>/` | publiek | Teaser van een cursus: de start en vier lessen uit verschillende modules; de rest zit niet in het bestand |
| `/leren/` | iedereen die aangemeld is | Mijn leerlijn: niveau en punten, voortgang per cursus en module, volgende stap, attesten, badges; beheerders zien alle cursussen (tester) |
| `/scores/` | iedereen die aangemeld is | Klassement algemeen, per bedrijf en binnen het eigen bedrijf; zo verdien je punten |
| `/cursus/<CODE>/` | met toegang | De volledige cursusapp met menubalk (startpagina, leerlijn, scores); voortgang in de databank (`cursus_gegevens`) |
| `/attest/<id>` | wie de link heeft | Attest (A4 liggend) afdrukken of als PDF bewaren, mailen, en controleren of het geldig is |
| `/attest/voorbeeld/<CODE>` | beheerder | Voorbeeldattest van een cursus |

## Franse versie
- Publieke pagina's in het Frans: `/fr/` (startpagina), `/fr/inscription/`, `/fr/connexion/`. Enkel de cursus BMC bestaat in het
  Frans; de andere zichtbare cursussen staan er als "en préparation". Een Franse aanvraag krijgt "[FR]" vooraan in de opmerking.
- Franse demo: `/fr/demo/BMC/` serveert `demo-fr.html` van de bron (`cursus.mts`, `FR_META`). Menubalk, demoband en disclaimer
  komen in het Frans via `ACADEMIE.taal = "fr"` (`cursus-academie.js`); de foutmelder volgt `lang="fr"` van de pagina.
- Voorleesstem FR: opnames per alinea in `public/media/bmc/fr/voix/`. Werkwijze: `scripts/cursusapps/frans/LEESMIJ.md`.
- De leeromgeving na het aanmelden (leerlijn, scores, beheer, centrale) is nog enkel Nederlands.

## Rollen
- **superadmin** (`superbetonman`): alles, plus prijzen, voorwaarden, verlengingsregels en beheerders.
- **beheerder**: dagelijks beheer (aanvragen, activeren, verlengen, centrales, versies).
- **centrale_verantwoordelijke** (op het scherm: beheerder van de onderneming): de contactpersoon uit de inschrijving.
  Maakt logins aan voor de eigen medewerkers, wijst plaatsen toe en kan collega's beheerder maken; op hoofdniveau ook alle locaties.
- **cursist**.

## Werkwijze
1. Aanvraag komt binnen (formulier, bestelling van een onderneming of verlengingsaanvraag). Het bedrag wordt vastgelegd.
2. Factureren in de eigen boekhoudtool → factuurnummer noteren.
3. Na betaling **Activeren**. Je krijgt een uitnodigingslink om door te sturen.
4. De beheerder van een onderneming voegt zelf medewerkers toe (elk een eigen login via een uitnodigingslink), wijst plaatsen toe en ziet voortgang en scorebord.

## Ondernemingen en facturatie
- Op het scherm heet een klant met meerdere medewerkers een **onderneming** (vroeger: centrale). In de code en de databank blijven
  de namen `centrale` (aanvraagtype, `/centrale/`, `/api/centrale/`) en `centrale_verantwoordelijke` (rol) ongewijzigd.
- Onderneming: naam en btw-nummer verplicht. De contactpersoon wordt bij activatie beheerder van de onderneming.
- Persoon: kan met een vinkje een factuur op naam van een bedrijf vragen (naam en btw-nummer, in `aanvragen.organisatie_naam`
  en `aanvragen.btw_nummer`). Er komt dan géén organisatie bij; de persoon blijft een gewone cursist.
- Btw-nummer: spaties en punten worden weggelaten, een Belgisch nummer zonder landcode krijgt `BE`, en een Belgisch nummer moet de
  controle modulo 97 doorstaan (`btwVeld` in `netlify/lib/db.mts`).
- Een verlenging neemt bedrijf, btw-nummer en facturatieadres over (onderneming: uit `organisaties`; persoon: uit de oorspronkelijke aanvraag).
- Oude links `/aanvragen/?type=centrale` blijven werken; nieuwe links gebruiken `?type=onderneming`.

## Toegang en verlenging
- Modules en trajecten: 3 maanden toegang vanaf de start. Updates in die periode zijn inbegrepen.
- Verlenging: 1 maand voor 25 % van de oorspronkelijke prijs, maximaal 3 keer, aan te vragen binnen 3 maanden na de start.
  Alle waarden staan in **Beheer → Instellingen** (tabel `instellingen`).
- Niet verlengd → de toegang stopt op de einddatum. De voortgang blijft bewaard.

## Versies per module
- Status: concept → (proef) → actueel → archief. Eén actuele versie per module.
- Een nieuwe versie start als kopie. Het overzicht toont per les en toetsvraag: nieuw, inhoudelijk gewijzigd, redactioneel gewijzigd, weggevallen, verplaatst.
- Elke gewijzigde les of vraag moet je beoordelen (inhoudelijk of redactioneel) vóór publicatie.
- Bij publicatie als actueel gaan cursisten met lopende toegang mee. Afgeronde lessen met dezelfde sleutel en zonder inhoudelijke wijziging blijven afgerond; een geslaagde toets blijft geldig als geen enkele vraag inhoudelijk wijzigde.
- Proefversie: enkel zichtbaar voor de proefgroep (personen of hele centrales).

## Cursusapps
- De cursussen zijn gebouwd als losse apps (claude.ai-artifacts). Ze staan in de tabel `cursus_bestanden`, **niet** in deze publieke repo.
- `public/cursus-academie.js` levert de functies die de apps verwachten (`window.claude.use("db" | "user" | "downloads")`):
  voortgang en eigen gegevens gaan per gebruiker naar `/api/leren/gegevens/<CODE>`. Het voegt ook de disclaimer, de demoband en de foutmelder toe.
  Verder (voorlopig, op vraag van de opdrachtgever): afdrukken en kopiëren staan uit in de demo en bij cursisten
  (afdrukversie en fiches verborgen, `window.print` en Ctrl/Cmd+P of S geblokkeerd, geen selectie, kopiëren of rechtsklik buiten
  invulvelden; een afdruk toont enkel een melding). De beheerdersversie houdt alles. Onder elk beeld en filmpje (`.m-frame.has`)
  staat een melding dat de beelden nog voorlopig zijn. Een demo die ook in het Frans bestaat (`FR_DEMO`) krijgt een taalkeuze
  NL/FR met vlag in de menubalk; dezelfde les opent in de andere taal.
- Toegang tot `/cursus/<CODE>/`: beheerders altijd (tester); een cursist als hij toegang heeft tot alle modules van de cursus.
- Twee versies per cursus: `index.html` voor cursisten (zonder opnamebriefings, AI-prompts, posterprompts en mediaplan; de
  beeldvakken staan als placeholder "Volgt binnenkort") en `beheer.html` voor beheerders (met die productie-informatie).
  De demo vertrekt van de cursistenversie. Die teksten zitten dus ook niet in de broncode die een cursist ontvangt.
- Demo (`demo.html`): de start (module 0) en vier lessen, elk uit een ander hoofdstuk en verspreid over de cursus.
  De keuze staat per cursus in `bouw.mjs` (`demo: ["m1-l1", "m4-l1", ...]`). Uit een los modulescript gaat enkel de
  gekozen les mee, ingebouwd in `demo.html`. Elke module toont in de demo "1 van 7 onderdelen in de demo".
  Met `snoei: true` (PLM, VRK, BT3) blijven in de demo ook enkel de animaties van de demolessen staan, plus `traject` voor de startpagina.
- Bijwerken: `scripts/cursusapps/bouw.mjs` (volledige versie + demo, met de haken uit `haken.mjs`) en `scripts/cursusapps/opladen.mjs`.
- Knoppen onderaan een les (`metKnoppen`, `haken.mjs`): vorige, voltooid en volgende even groot, de titel van de vorige of volgende les
  eronder; een juist antwoord op de controlevraag zet de les op voltooid. Zo staat het ook in de opgeslagen apps (23 november 2026).
- Een module toevoegen aan een app met een stub in `COURSE` (`{ id: "m7", ..., avail: false, preview: "..." }`): zet vlak vóór
  `const REG = ...` het blok `Object.assign(ANIMS, {...}); const M7 = {...};` en daarna
  `[M7, ...].forEach(m => { const i = COURSE.findIndex(x => x.id === m.id); if (i >= 0) COURSE[i] = m; });`. Zo deed CSC het met
  modules 2–5, en zo kwamen in november 2026 de ontbrekende modules van PLM en VRK en de hele Masterclass 3.0 (BT3) erbij.
  Een werkfiche bij een latere module: `Object.assign(FD, {...})` en daarna FD opnieuw op `FICHES` toepassen; `bouw.mjs` haalt die
  inhoud uit de demo, net als `FD` zelf.
- BT3 (Masterclass betontechnologie 3.0) gebruikt de motor van de PLM-app (zelfde lessen, animaties, voorlezen, toetsen en
  voortgang), met een eigen accentkleur. Voorbeeldcentrale in alle cursussen: Beter BetonCentrale (BBC).

## Cursussen op de startpagina en online
- Per cursus kies je in **Beheer → Cursussen** hoe ze publiek verschijnt (`cursussen.startpagina`, migratie 006):
  | Keuze | Startpagina en prijzen | Demo | Inschrijven | Cursus voor cursisten |
  |---|---|---|---|---|
  | **Niet tonen** (`niet_tonen`) | niet zichtbaar | enkel beheerders | nee | offline |
  | **In voorbereiding** (`voorbereiding`) | "in voorbereiding", zonder prijs | publiek | nee | offline |
  | **Inschrijven mogelijk** (`inschrijven`) | met prijs en inschrijfknop | publiek | ja | online |
- Online (`cursussen.gepubliceerd`) is precies "inschrijven mogelijk"; een controle in de databank houdt de twee kolommen gelijk.
  Offline: enkel beheerders (tester); een cursist met toegang krijgt "in voorbereiding" of "tijdelijk offline", de voortgang blijft bewaard.
- Te koop (`product_te_koop`): een actief product waarvan elke cursus op "inschrijven mogelijk" staat; een abonnement blijft altijd te koop.
  Dat geldt voor `/api/producten` (startpagina, prijzen, inschrijfformulier), de aanvraag zelf en de bestelling van een onderneming.
- De startpagina toont pas cursussen nadat ze uit de databank geladen zijn, zodat een verborgen cursus niet even opduikt.
- Elke cursus heeft modules en een product `CRS-<CODE>` (VRK, PLM, CSC, BT1, BT2 sinds migratie 004, BT3 sinds migratie 009, nog zonder prijs).
  Modules in voorbereiding staan met `gepubliceerd = false`; op de startpagina heten die cursussen "eerste modules online".
  Sinds migratie 009 zijn alle modules van PLM en VRK klaar.
- Boven elke cursus (en demo) staat een menubalk: startpagina, mijn leerlijn, scores (en beheer of mijn centrale). In de bovenbalk van
  de app zit een knop terug naar de leerlijn (in een demo: naar de cursussen).

## BMC en BPB: twee cursussen, één bron
- **Betonmixerchauffeur (BMC)** en **betonpompbediende (BPB)** zijn aparte cursussen: elk een kaart op de startpagina,
  een eigen product (`CRS-BMC`, `CRS-BPB`), leerlijn en attest. Samen bestaan ze als **pakket** (`PAK-BMC-BPB`, bv. voor een mixerpomp).
- De inhoud blijft één geheel in de **bron** `BMC-BPB` (migratie 007): één cursusapp met de start, de basis (1–4) en beide trajecten;
  de modules en hun versies hangen aan BMC-BPB (*Beheer → Versies*). De basis onderhoud je dus één keer.
- Een afgeleide cursus heeft `cursussen.bron` (de bron), `app_modules` (de app-modules die ze toont, met de start `m0`) en
  `app_meta` (titel, inleiding en afdrukondertitel in de app). Welke databankmodules erbij horen, volgt uit `modules.app_id`
  (view `v_cursus_modules`): een basismodule hoort bij BMC-BPB, BMC en BPB.
- `/cursus/BMC/` en `/demo/BMC/` serveren de app van de bron met een eigen configuratie (`cursus.mts`). Direct na `const COURSE = [...]`
  roept de app `window.ACADEMIE_FILTER` op (de *filterhaak*, `scripts/cursusapps/haken.mjs`): `cursus-academie.js` laat daar de
  modules van het andere traject weg en zet de titel, vóór de app iets toont. Zonder filterhaak weigert de server de afgeleide cursus.
- **Voortgang** staat bij de bron (`/api/leren/gegevens/BMC-BPB`): wie beide volgt, doet de basis één keer. In de leerlijn telt de basis
  in elke cursus mee voor de voortgang, maar voor punten, lessen, toetsen en badges maar één keer. Wie enkel BMC heeft, ziet BPB niet.
- De bron zelf staat altijd op "niet tonen", komt niet in de leerlijn en krijgt geen attest; beheerders openen ze als tester.
- Producten horen bij elke cursus waarvan ze een deel zijn of die ze helemaal omvatten (`product_cursussen`): een basismodule en het
  pakket staan bij BMC én BPB. Te koop (`product_te_koop`): elke module van het product zit in een cursus met "inschrijven mogelijk".
- Een nieuwe module in een traject: in de app (bron) toevoegen, in `modules` met `app_id` registreren en de app-id in `app_modules`
  van de juiste cursus(sen) zetten. *Beheer → Cursussen* toont per afgeleide cursus haar modules.

## Leerlijn, scores en attesten
- **Lessenlijst.** De apps houden hun modules en lessen in `COURSE`, binnen een afgesloten functie. Een haak (`window.ACADEMIE_COURSE`,
  ingevoegd door `bouw.mjs` en voor de bestaande bestanden door migratie 004) geeft ze door; `cursus-academie.js` stuurt ze naar
  `/api/leren/structuur/<CODE>` (tabel `cursus_structuur`). BT1 en BT2 hebben geen `COURSE`: de brug leest de modules uit de pagina.
  Een beheerder die de cursus opent, **bevestigt** de lessenlijst (ook na elke nieuwe versie van de app: *Beheer → Cursussen* toont het).
  Een cursist kan enkel een eerste, voorlopige lijst aanleveren. Attesten komen er alleen met een bevestigde lijst.
- **Voortgang.** Uit het voortgangsdocument van de app (`data/users/<id>/progress`: `done`, `quiz`). Een toets telt als afgerond zodra
  ze geslaagd is. BT1 en BT2 bewaren enkel in de browser; de brug synchroniseert dat met het account (ook naar een ander toestel).
- **Wie ziet wat.** Deelnemer: *Mijn leerlijn*. Bedrijf: *Centrale → Leerlijn* (matrix medewerkers × cursussen, detail per medewerker)
  en *Scorebord*. Superadmin en beheerders: *Beheer → Leerlijn* (alle bedrijven, filter en zoeken; attest intrekken of handmatig uitreiken).
- **Punten** (`netlify/lib/leerlijn.mts`): les 10, praktijkopdracht 15, toets 20, toets zonder fouten +10, module af +25, cursus af +100,
  badge +20. Zes niveaus (Starter tot Meester) en elf badges. Klassement: alle deelnemers (voornaam en initiaal), bedrijven (gemiddelde
  per deelnemer met een opleiding) en het eigen bedrijf. Beheerders (testers) tellen niet mee.
- **Attest.** Vanzelf bij een volledig afgeronde cursus (alle lessen in de modules die online staan, alle toetsen geslaagd), één per
  persoon en cursus, met nummer `BSA-<jaar>-<volgnummer>`. Een ingetrokken attest komt niet vanzelf terug (wel handmatig).
  Afdrukken of als PDF bewaren vanuit de attestpagina. **Mailen**: de deelnemer, zijn centrale of een beheerder; via Brevo als
  `BREVO_API_KEY` en `MAIL_AFZENDER` ingesteld zijn, anders opent het eigen mailprogramma met het bericht klaar. Maximaal 10 mails per attest per dag.

## Lichte en donkere modus
- Knop met zon of maan in de kopbalk van elke pagina (`public/thema.js`, in `<head>`) en in de bovenbalk van elke cursus (`cursus-academie.js`).
- Zonder keuze volgt de site het toestel; de keuze wordt in de browser bewaard (`academie-thema`) en geldt op de site en in de cursussen.

## Meldingen
- Knop **Fout melden** rechts op elke pagina en in de cursussen (`public/fout.js`), naar het model van de bevindingen in Betosoft:
  melding over het scherm of over een aangeduid onderdeel, met ernst, automatische context en schermafbeelding.
- Opvolging in **Beheer → Meldingen** (status en antwoord); aangemelde gebruikers zien hun meldingen via *Mijn meldingen*.

## Mails naar Betosoft en dagrapport (migratie 015)
- Mail bij elke nieuwe **demo-aanvraag** (demoformulier) en elke nieuwe **aanvraag** (inschrijving, gratis demotoegang, bestelling
  van een onderneming, verlenging door een onderneming, hernieuwing van een demotoegang). `lib/melding.mts`; een mislukte mail laat de aanvraag nooit mislukken.
- **Dagrapport** elke ochtend om 6.00 UTC (geplande functie `functions/dagrapport.mts`): demo-aanvragen en -bezoeken, aanvragen,
  lopende demotoegang, wie zich aanmeldde, wie actief was in welke cursus, attesten en meldingen van de laatste 24 uur.
  Met de hand: *Beheer → Instellingen → Rapport nu naar mij sturen*.
- Ontvangers en aan/uit: *Beheer → Instellingen → Meldingen per mail* (`instellingen`: `melding_email`, `melding_demo`,
  `melding_aanvraag`, `dagrapport`). Zonder ontvangers gaat alles naar de actieve superadmins. Nodig: `BREVO_API_KEY` en `MAIL_AFZENDER`.

## Demo-bezoekers beheren (migratie 015)
- De demo is publiek: iedereen die `/demo/<CODE>/` of `/fr/demo/<CODE>/` opent (ook via een doorgestuurde link), kan het formulier invullen.
- *Beheer → Demo*: **Deactiveren** sluit de demo voor dat e-mailadres (alle lijnen; link, code en cookie werken niet meer, een nieuwe
  aanvraag wordt geweigerd); **Activeren** zet ze terug. **Verwijderen** wist één lijn. Alles komt in het logboek.

## Gratis demotoegang tot de volledige cursus (migratie 015)
- Inschrijfformulier (NL en FR): vinkje **Gratis demotoegang** (of de link `/aanvragen/?demo=1`). Enkel als persoon, enkel een cursus
  (geen abonnement), zonder facturatie. De aanvraag staat in *Beheer → Aanvragen* als "gratis demotoegang" (`aanvragen.demo`).
- **Activeren** (geen factuurnummer nodig, `activeer_demo`): een toegangsrecht met `demo = true`, `platform_vereist = false` en een
  einddatum na `demo_dagen` dagen (standaard 7, *Beheer → Instellingen*). De persoon krijgt meteen een mail met de link om een wachtwoord te kiezen.
- Na afloop: de dag erna een mail met de link naar *Mijn leerlijn*; daar (en vanaf 2 dagen voor het einde) staat de knop
  **Nog 7 dagen aanvragen** (`POST /api/leren/demotoegang/<recht>`, `vraag_demo_verlenging`). Dat wordt een aanvraag
  "demotoegang hernieuwen"; Betosoft krijgt een mail en activeert: opnieuw `demo_dagen` dagen vanaf vandaag, met een mail aan de persoon.
  De cursus zelf toont bij een afgelopen demotoegang "Je demotoegang is afgelopen" met dezelfde link.

## Databank
- `migraties/002_versies.sql`: versies, instellingen, verlengingen, locaties, uitnodigingen, medewerkerstand.
- `migraties/003_cursusapps_meldingen.sql`: cursusbestanden, voortgang per cursusapp, meldingen; cursussen LAB, DSP, MENG, AI open met modules en producten.
- `migraties/004_online_leerlijn_scores_attesten.sql`: modules en producten voor VRK, PLM, CSC, BT1, BT2; alle cursussen online;
  `cursus_structuur`; attesten met momentopname en mailteller; de haak in de opgeslagen cursusapps.
  De basis (stap 1) werd rechtstreeks in Neon aangemaakt.
- `migraties/005_ondernemingen_facturatie.sql`: verlenging neemt de facturatiegegevens mee; meldingen zeggen "onderneming" i.p.v. "centrale".
- `migraties/006_startpagina_keuze.sql`: `cursussen.startpagina` (niet tonen, in voorbereiding, inschrijven mogelijk) en `product_te_koop`.
  Wat online stond, werd "inschrijven mogelijk"; wat offline stond, "niet tonen".
- `migraties/007_bmc_bpb_apart.sql`: BMC en BPB als afgeleide cursussen van de bron BMC-BPB (`bron`, `app_modules`, `app_meta`,
  `modules.app_id`, `v_cursus_modules`, `product_cursussen`); TRJ-BMC/TRJ-BPB worden CRS-BMC/CRS-BPB, CRS-BMC-BPB wordt PAK-BMC-BPB.
  Daarna eenmalig `scripts/cursusapps/haak-filter.mjs BMC-BPB` voor de filterhaak in de opgeslagen app.
- `migraties/008_csc_milieu_mvo.sql`: CSC wordt "Milieu, CSC en maatschappelijk verantwoord ondernemen", voor betoncentrales en
  prefabfabrieken (geen betontechnologie of chauffeursinhoud meer). Nieuwe moduletitels 1–11 en module 12; niveau 1 (1–5) is
  herbouwd in de cursusapp. Het oude niveau 2 (6–11) staat verborgen in de app (`oud-m6` … `oud-m11`, werkfiches in `FD_N2`),
  om om te zetten naar het nieuwe plan.
- `migraties/009_modules_af_masterclass.sql`: alle modules van PLM en VRK klaar (CSC niet: zie de ombouw tot "Milieu, CSC en MVO"); nieuwe cursus BT3 (Masterclass betontechnologie 3.0)
- `migraties/010_platformtoegang.sql`: product ABO-PLATFORM, toegang tot het platform 10 euro per maand per persoon, minimum één jaar (120 euro per jaar), verlengt per jaar; daarbovenop de cursusprijs. De oude abonnementen voor alle cursussen gaan uit de verkoop. Het product geeft op zich geen toegang tot een cursus (enkel facturatie).
- `migraties/011_cursus_via_platform.sql`: een cursus (module, traject, pakket) heeft geen eigen einddatum meer en is open zolang de gebruiker geldige platformtoegang heeft (`v_platform_toegang`, persoonlijk of via een plaats). Zonder platformtoegang is ze dicht (`/cursus/` en `/leren/` melden dat). Kolom `toegangsrechten.platform_vereist`; rechten van vóór de migratie houden de oude regel. Geen verlenging per maand meer voor die rechten (`v_verlenging_stand.maximum` = 0).
- `migraties/012_voortgang_reset.sql`: `reset_voortgang(gebruiker, cursus, door)` wist de voortgang van één cursus voor één persoon (cursus_gegevens bij de bron, voortgang en toetspogingen); attesten en badges blijven. Beschikbaar voor beheerders (`POST /api/beheer/cursisten/<id>/reset`) en voor de beheerder van een onderneming (`POST /api/centrale/medewerkers/<id>/reset`), in het venster van een deelnemer (Leerlijn). De naam van een medewerker ligt vast in het portaal van de onderneming; enkel Beheer kan een tikfout corrigeren (`POST /api/beheer/cursisten/<id>/naam`, in het logboek).
- `migraties/013_demo_bezoekers.sql`: (aangevuld door 014: altijd via mail, link of code van 6 cijfers, geen toegang zonder mail) een demo opent pas na het demoformulier (naam, e-mail, telefoon, onderneming). `lib/demo.mts` (`demoPoort`) staat voor `/demo/<CODE>/` en `/fr/demo/<CODE>/`; `POST /api/demo/aanvraag` (`functions/demo.mts`) bewaart de aanvraag en mailt een persoonlijke link via Brevo (30 dagen geldig; de link zet het cookie `academie_demo`, 90 dagen, voor alle demo's). SMS erbij als `SMS_AFZENDER` ingesteld is (Brevo-smskrediet nodig). Zonder werkende mail opent de demo meteen. Aangemelde gebruikers gaan gewoon door. Overzicht en CSV: Beheer → Demo. Demo's worden niet meer gecachet (`private, no-store`).
- `migraties/014_demo_code.sql`: code van 6 cijfers in de demomail (24 uur, max. 5 pogingen, `POST /api/demo/code`); de demo opent nooit meer zonder mail. Cookies van aanvragen zonder mail gelden niet meer.
  met acht modules en product `CRS-BT3`, op "niet tonen"; de abonnementen heten "Academy-abonnement". Uitvoeren na het opladen van de
  nieuwe cursusbestanden; daarna elke cursus één keer openen als beheerder om de lessenlijst te bevestigen.
- `migraties/015_demo_beheer_meldingen.sql`: demo-bezoekers deactiveren (`gedeactiveerd_op`), gratis demotoegang (`aanvragen.demo`,
  `aanvragen.taal`, `toegangsrechten.demo`, `activeer_demo`, `vraag_demo_verlenging`) en de instellingen voor meldingen, dagrapport en `demo_dagen`.
- Bedrijfsregels zitten in databankfuncties: `activeer_aanvraag`, `activeer_demo`, `vraag_demo_verlenging`, `verleng_recht`, `vraag_verlenging`, `wijs_plaats_toe`,
  `voeg_cursist_toe`, `nieuwe_versie`, `beoordeel_wijziging`, `publiceer_versie`, `zet_op_versie`. Elke actie komt in `auditlog`.

## Omgevingsvariabelen (Netlify, productie)
- `DATABASE_URL` – verbinding met Neon
- `SESSIE_GEHEIM` – sleutel voor de aanmeldsessie
- `BREVO_API_KEY`, `MAIL_AFZENDER` (geverifieerd in Brevo), optioneel `MAIL_AFZENDER_NAAM` – attesten, demolinks, meldingen aan Betosoft,
  dagrapport en mails over de demotoegang (zonder: attesten via het eigen mailprogramma, de rest wordt niet gemaild)

## Lokaal controleren
```
npm install
npx tsc -p .
```

## Volgende stappen
Inhoudseditor en cursusspeler · toetsen op de server afnemen (nu beoordeelt de app zelf) · PDF als bijlage bij het attest ·
e-mails via Brevo ook voor uitnodiging, herinnering voor het einde en verlenging · klassement cachen als het aantal deelnemers groeit.
