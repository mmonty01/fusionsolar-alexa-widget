# Privates Alexa-Widget: Huawei FusionSolar auf dem Echo Show 15

Offiziell gibt es keinen Huawei-Alexa-Skill und kein FusionSolar-Widget.
Dieses Paket ist dein eigener, privater Alexa Skill mit APL-Widget.
Er wird **nicht** im Skill Store veröffentlicht und läuft nur auf deinen Geräten.

Angezeigte Werte: PV-Leistung, Verbrauch, Netz (Einspeisung negativ/grün,
Bezug positiv/rot), Tagesertrag; im Vollbild zusätzlich Monat, Gesamt und
Einnahmen heute in CHF, falls FusionSolar sie liefert.

## Die 3 Schritte, die nur du machen kannst

1. **Amazon-Developer-Konto** anlegen und Skill erstellen (Schritt 1–3 unten).
2. **Kiosk-URL** im FusionSolar-Webportal erzeugen und als Umgebungsvariable einsetzen (Schritt 4–5).
3. **Widget** auf dem Echo Show 15 aus der Widget Gallery zum Homescreen hinzufügen (Schritt 7).

Alles andere (Code, APL-Design, Interaction Model, Tests) liegt fertig in diesem Ordner.

## Schritt 1: Amazon-Developer-Konto

1. Auf https://developer.amazon.com/alexa/console/ask mit **demselben Amazon-Konto**
   anmelden, das auch auf dem Echo Show 15 läuft. Nur dann taucht der private
   Skill auf deinem Gerät auf.
2. Falls nötig: Developer-Konto kostenlos erstellen (Name, Land Schweiz).

## Schritt 2: Skill anlegen

1. In der Alexa Developer Console: **Create Skill**.
2. Name: `Meine Solaranlage`, Sprache: **Deutsch (DE)**.
3. Modell: **Custom**, Hosting: **Alexa-hosted (Node.js)**.
4. Vorlage: **Start from Scratch**, dann **Create Skill**.
5. Unter **Build → Interfaces** aktivieren:
   - Alexa Presentation Language (APL)
   - Data Store
   - Data Store Package Manager (falls separat aufgeführt)
   Danach **Save Interfaces** und **Build Model**.
   Alternativ steht alles schon in `skill-package/skill.json`, falls du mit der ASK CLI arbeitest.

## Schritt 3: Code und Interaction Model einfügen

1. **Interaction Model:** In der Console unter **Build → Interaction Model → JSON Editor**
   den Inhalt von `skill-package/interactionModels/custom/de-DE.json` einfügen,
   **Save Model**, dann **Build Model**.
   Invocation Name ist `meine solaranlage` („Alexa, öffne meine Solaranlage“).
2. **Lambda-Code:** Reiter **Code** öffnen. Alle Dateien aus `lambda/` in den
   Code-Editor übernehmen:
   - `index.js`, `fusionsolar.js`, `format.js`, `datastore.js`, `updater.js`
   - `apl-fullscreen.json`, `apl-widget.json`, `package.json`
   Am einfachsten: Dateien im Editor neu anlegen und Inhalt hineinkopieren.
   Danach **Save** und **Deploy**.
3. **Widget-Dokument:** Unter **Build → Multimodal Responses → Widget → Create Widget**
   ein Widget anlegen und den Inhalt von `widget/widget-document.json` als
   APL-Dokument einfügen, als Data Source den Inhalt von
   `widget/widget-datasource.json` (Startwerte, werden durch echte Daten ersetzt).
   Widget-Name z. B. `Solaranlage`. Speichern und Skill erneut bauen.
   Hinweis: Amazon verwaltet Widgets als APL-Paket; die Console erzeugt dieses
   Paket aus Dokument + Data Source. Das Widget liest danach aus dem
   Geräte-Data-Store (Namespace `FusionSolar`, Key `status`), den der
   Lambda-Code bei jedem Skill-Start und bei der Widget-Installation füllt.

## Schritt 4: Kiosk-URL in FusionSolar erzeugen

1. Im Browser bei FusionSolar anmelden, z. B. https://eu5.fusionsolar.huawei.com/
   (Region kann abweichen, z. B. `region03eu5`; nimm die Adresse, mit der du dich sonst anmeldest).
2. Deine Anlage auswählen („Meine Anlage“).
3. Oben auf **Kiosk** klicken.
4. Im Dialog den Kiosk-Modus mit dem Schalter **aktivieren**.
5. Die angezeigte URL kopieren. Sie sieht so aus:
   `https://region03eu5.fusionsolar.huawei.com/pvmswebsite/nologin/assets/build/index.html#/kiosk?kk=XXXXXXXX`
6. **Wichtig:** Wer diese URL hat, sieht deine Anlagendaten ohne Login.
   Wie ein Passwort behandeln, nicht teilen, nicht in Screenshots zeigen.
   Der `kk`-Token läuft typischerweise nach ca. einem Jahr ab; dann hier
   einfach einen neuen erzeugen und die Variable aktualisieren.

## Schritt 5: Umgebungsvariablen setzen

Alexa-hosted: In der Console unter **Code** gibt es keine freien
Umgebungsvariablen wie in der AWS-Konsole. Zwei Wege:

- **Einfach (Alexa-hosted):** In `lambda/fusionsolar.js` oben die Werte direkt
  als Fallback eintragen ist **nicht** empfohlen (Token im Code). Stattdessen
  in der Console unter **Code → .env** (falls angeboten) bzw. über
  `process.env`-Ersatz in einer eigenen, nicht geteilten Datei `config.local.js`
  arbeiten. Diese Datei nie weitergeben.
- **Sauber (eigene Lambda):** Skill-Endpunkt auf eine eigene AWS-Lambda in
  `eu-west-1` zeigen lassen und dort echte Umgebungsvariablen setzen.
  Das ist der empfohlene Weg, wenn du den Skill länger betreibst.

Variablen (siehe `.env.example`):

| Variable | Wert |
|---|---|
| `FUSIONSOLAR_KIOSK_URL` | volle Kiosk-URL aus Schritt 4 (empfohlen) |
| `FUSIONSOLAR_KIOSK_KK` | alternativ nur der `kk`-Wert, plus `FUSIONSOLAR_REGION` |
| `FUSIONSOLAR_MOCK` | `1` für Vorschau ohne echte Daten |
| `ALEXA_CLIENT_ID` / `ALEXA_CLIENT_SECRET` | Skill-Credentials aus der Console (für den Data-Store-Push aufs Widget) |
| `ALEXA_API_ENDPOINT` | `https://api.eu.amazonalexa.com` |

Ohne `ALEXA_CLIENT_ID/SECRET` läuft der Skill und die Vollbild-Ansicht,
aber das Widget wird nicht aktiv mit neuen Werten gefüttert.

## Schritt 6: Testen

1. **Simulator:** Console → **Test** → „Development“ aktivieren.
   Eingeben oder sagen: `öffne meine solaranlage`.
   Erwartung: Sprachausgabe mit PV, Verbrauch, Netz, Tagesertrag und
   Vollbild-Ansicht. Mit `FUSIONSOLAR_MOCK=1` siehst du die Mock-Werte
   (2,11 kW PV, 0,65 kW Verbrauch, −1,46 kW Netz, 0,84 kWh heute).
2. **Auf dem Gerät:** „Alexa, öffne meine solaranlage“ zum Echo Show 15 sagen.
   Der Skill ist als Development-Skill automatisch auf Geräten desselben
   Amazon-Kontos verfügbar. **Nicht** auf „Beta“ oder „Veröffentlichen“ klicken.

## Schritt 7: Widget auf den Homescreen

1. Auf dem Echo Show 15 von oben nach unten wischen und **Widget Gallery** öffnen.
2. Dein Widget **Solaranlage** suchen und mit **+** hinzufügen.
3. Einmal „Alexa, öffne meine solaranlage“ sagen, damit der erste
   Data-Store-Push die echten Werte ins Widget schreibt.
4. Tippen auf das Widget öffnet den Skill im Vollbild.

## Aktualisierung und Einschränkungen (ehrlich)

- **Kiosk-Verzögerung:** FusionSolar speichert Kiosk-Daten zwischen; die Werte
  können bis ca. 30 Minuten alt sein. Das ist keine Echtzeit wie in der App.
- **Widget-Refresh:** Amazon-Widgets aktualisieren sich nicht von selbst im
  Minutentakt. Neue Werte kommen, wenn der Skill läuft, das Widget installiert
  wird oder der optionale Updater (`lambda/updater.js`) periodisch läuft.
  Empfehlung für den Updater: alle 15–30 Minuten, z. B. als zweite Lambda mit
  EventBridge-Zeitplan oder per Cron auf einem eigenen Rechner/Raspberry Pi.
  Dafür zusätzlich `ALEXA_USER_ID` setzen (steht in den Skill-Logs nach dem
  ersten Start auf dem Gerät).
- **Verbrauch/Netz:** Das Kiosk-JSON liefert sicher PV-Leistung und Erträge
  (`realKpi`). Verbrauch und Netz stehen je nach Anlage/Portalversion in
  weiteren Feldern; der Parser sucht defensiv nach mehreren Feldnamen und
  leitet den dritten Wert ab, wenn zwei bekannt sind. Fehlen sie, zeigt das
  Widget „–“ statt falscher Zahlen. Mit Smart Meter (wie bei dir, die App
  zeigt „Privat“ und „Netz“) sind die Werte in der Regel vorhanden.
- **Token-Ablauf:** Nach ca. einem Jahr neuen Kiosk-Link erzeugen (Schritt 4).
- **Privat lassen:** Kein Skill-Store-Release, keine Beta-Einladungen nötig.
  Development-Skills laufen nur auf Geräten deines Kontos.

## Option: Northbound API statt Kiosk

Für echtere Echtzeitdaten gibt es die offizielle FusionSolar Northbound API
(OpenAPI, `thirdData/getStationRealKpi`, `getDevRealKpi`). Dafür brauchst du
ein API-Konto, das dein Installateur (Helion) für dich anlegen muss, mit
Benutzername/Passwort und Station-Code. Das ist der sauberere, aber langsamere
Weg (Installateur anfragen). Der Kiosk-Weg läuft ohne Installateur und reicht
für ein Wand-Widget. Wenn du die API-Zugangsdaten hast, kann `fusionsolar.js`
darauf umgestellt werden; Anzeige und Widget bleiben gleich.

## Tests lokal

```bash
cd lambda && npm test
```

Die Tests parsen ein Mock-Kiosk-JSON (`tests/mock-kiosk.json`), prüfen
Einspeisung/Bezug-Farben, deutsche Formatierung und die URL-Logik.

## Quellen

- Amazon: Add a Widget to Your Skill / About Widgets and APL –
  https://developer.amazon.com/en-GB/docs/alexa/alexa-presentation-language/about-widgets-and-apl.html
- Amazon: APL Data Store Extension (`alexaext:datastore:10`) –
  https://developer.amazon.com/en-GB/docs/alexa/alexa-presentation-language/apl-ext-data-store-extension.html
- Amazon: Data Store REST API Reference (EU-Endpunkt, Scope `alexa::datastore`) –
  https://developer.amazon.com/en-US/docs/alexa/alexa-presentation-language/data-store-rest-api-reference.html
- Amazon Blog: How to create, install and maintain APL Widgets –
  https://developer.amazon.com/en-US/blogs/alexa/alexa-skills-kit/2023/10/alexa-apl-widgets-october-2023
- FusionSolar Kiosk-JSON (`station-kiosk-file`, `realKpi`-Felder) –
  https://github.com/DiedB/Homey-SolarPanels/issues/179
- Kiosk-Modus aktivieren und URL kopieren –
  https://raw.githubusercontent.com/tijsverkoyen/HomeAssistant-FusionSolar/v3.0.5/README.md
- Kiosk-Cache bis 30 Minuten, kk-Token ca. 1 Jahr gültig –
  https://mcvendrell.medium.com/how-to-integrate-fusion-solar-from-huawei-with-alexa-377698ab058c

## Lessons learned (Echo Show 15, Dec 2026)

- Huawei offers no official Alexa skill/widget for FusionSolar. This is a private
  custom skill with an APL homescreen widget, an AWS Lambda backend (eu-west-1,
  Node.js 26, async handler — callback handlers are deprecated), Alexa Data
  Store push, and an EventBridge Scheduler (`rate(15 minutes)`) for auto-refresh.
- The FusionSolar kiosk JSON only contains PV power and day/month/total yield.
  House consumption, grid feed-in/import and self-consumption come from an
  unofficial web-portal login client (`lambda/web.js`) with kiosk fallback.
  The official route is the FusionSolar Northbound API via your installer.
- AVG graphics: put the graphic in the document `graphics` block and reference
  it by plain name (`"source": "houseGraphic"`, no `@`). Inline AVG objects and
  `@name` references render as blank space.
- Animating a `VectorGraphic` component's opacity did not work on the device.
  Animated flow dots are absolutely positioned `Text` components (`●`) with
  `AnimateItem` opacity, per-dot `delay` for travel direction, and a
  data-bound `duration` that scales with power.
- "Send again" in the Alexa Developer Console adds another widget copy on the
  Echo instead of replacing it. Remove all copies on the device and add the
  widget once from the gallery after code changes (cache!).
- Copy `ALEXA_USER_ID` exactly from the CloudWatch log line. A truncated ID
  fails the Data Store push with `Invalid input length 222`.
- All credentials live only in Lambda environment variables. Never commit them.
