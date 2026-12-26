# Markus Combo Widget V1 – Installation

## Update 26.12.2026: Kurven als PNG statt AVG (Live-Bug)
Live Echo 15: Achsen/Tief-Hoch da, Sparkline-Kurven leer –
VectorGraphic/AVG wurde nicht gerendert. Fix: Lambda rendert
Kurve+Fläche+Gridlines als PNG (600x56, reines JS in
lambda/sparkpng.js, keine Dependencies), liefert data:-URI
Felder acn/eur/usdSparkImg im DataStore (je ~1-3 KB), Widget
zeigt Image statt VectorGraphic, AVG/graphics entfernt.
Datasource-Sample mit PNGs aktualisiert. Tests grün inkl.
PNG-Dekodierung. Vorschau preview-markus-png-kurven.png.
Install 3 Schritte: 1) markus-widget-lambda.zip in Lambda
markus-widget Deploy -> Test {}. 2) widget-document.json
Widget Markus ersetzen -> Build. 3) widget-datasource.json
ersetzen (Simulator muss Kurven zeigen) -> Send Echo 15.
Foto: Kurven sichtbar bei ACN/EUR/USD.


## Update 25.12.2026: Achse zur 30-Tage-Kurve
Markus: «Es braucht irgendwie eine Achse zum Verstehen der Kurve.»
Neu je ACN/EUR/USD: «Tief … · Hoch …» über der Kurve, Gridlines
oben/Mitte plus stärkere Baseline unten in der VectorGraphic,
darunter Start links und Ende rechts mit Datum + Wert
(z. B. ACN «25.11. $240» → «24.12. $226», Tief $214 · Hoch $257;
EUR «25.11. 1.101» → «24.12. 1.081», Tief 1.072 · Hoch 1.101;
USD «25.11. 1.204» → «24.12. 1.156», Tief 1.148 · Hoch 1.204,
echte Daten 25.12.2026 17:41). Lambda liefert die Datumsreihen
mit (Frankfurter-Daten, Yahoo-Timestamps), Achsenfelder
acn/eur/usdAxisStart/AxisEnd/AxisRange. Preis-Schrift 23→20dp,
damit alles Platz hat. **Vorschau zuerst freigeben:**
`preview-markus-combo-v1.png`. Installation nach Freigabe:
1. `markus-widget-lambda.zip` in Lambda `markus-widget` (eu-west-1)
   hochladen → Deploy → Test `{}`.
2. `widget/widget-document.json` Widget «Markus» ersetzen →
   Build → Send to Device Echo Show 15, Foto prüfen.
Tests grün (Achsenfelder, Bindungen, Gridlines), JSON valide.
Echo-Rendering der Kurve/Achse noch unverifiziert.

## Update 25.12.2026: 30-Tage-Verlauf als Kurve (statt Balken)
Markus: «Eine Kurve wäre cooler» — glatte Sparkline-Kurve mit Fläche
darunter unter ACN/EUR/USD, Farbe grün/rot wie Prozentzahl. Lambda
rechnet aus der Historie (Yahoo ACN 1mo/1d, Frankfurter 30 Tage)
einen Bezier-Pfad (Viewport 300x28), Widget zeichnet ihn per
VectorGraphic/AVG (Parameter sparkPath/sparkFill/sparkColor).
Fehlende Historie = flache Linie, Rest läuft weiter. Keine
Function-URL nötig.
**Vorschau zuerst freigeben:** `preview-markus-combo-v1.png`
(echte Daten 25.12.2026 17:39, ACN $225.76 -6.1%, EUR 1.081 -1.8%,
USD 1.156 -3.9%). Installation nach Freigabe, 2 Schritte:
1. `markus-widget-lambda.zip` in Lambda `markus-widget` (eu-west-1)
   hochladen → Deploy → Test `{}`.
2. `widget/widget-document.json` in Alexa Developer Console,
   Skill «Meine Solaranlage», Widget «Markus» ersetzen →
   Build → Send to Device Echo Show 15. Foto prüfen.
Ehrlich: Echo-Rendering der VectorGraphic-Kurve noch unverifiziert
(AVG-Parameter-Bindung ist der dokumentierte Weg, Foto nach
Installation zeigt es; falls leer, Fallback Balken-Version).

## Update 25.12.2026: Offline-Trip-Liste Jan–Mai 2027
Trips offline in `lambda/config.js` vorgeladen (Quelle TripIt/Flugüberwachung,
geprüft 25.12.2026), Lambda wählt Next + Danach automatisch nach Datum,
Footer «Trips offline, kein Sync». Liste: Indien·Sansibar 24.1.–1.2.,
Basel·Genf·New York 2.–8.2., Philippinen·Coron 25.2.–6.3.,
Las Vegas 10.–22.4., Cook Islands 24.4.–8.5.2027.
**Nur Lambda-Zip hochladen:** `markus-widget` → Zip → Deploy → Test `{}`.
Kein Widget-Dokument nötig (Footer kommt aus Lambda).

## Update 25.12.2026: Richtige nächste Trips
Statische Trips korrigiert (Quelle TripIt-Kalender, geprüft 25.12.2026):
NEXT TRIP Indien · Sansibar So 24. Jan–Mo 1. Feb 2027, LH1183 Zürich 08:55.
**Nur Lambda-Zip hochladen, kein Widget-Dokument:** AWS Lambda
`markus-widget` (eu-west-1) → `markus-widget-lambda.zip` hochladen →
Deploy → Test `{}`. Danach Echo prüfen (in 30 / in 39 Tagen ab 25.12.).

## Update 25.12.2026: Wetter-Box entfernt (Feedback Colette)
Wetter sieht man daneben am Echo Show 15, darum Wetter-Box raus,
Rest grösser: Header, Schulferien/Phase 2, Financials und Trips mit
grösserer Schrift, mehr Padding/Abstand, Karten strecken sich per
`grow` auf die volle Höhe. Redundante «30 Tage» in den Kurs-Karten
entfernt (steht im Financials-Titel), Footer ohne Wetter-Quelle.
**Nur Widget-Dokument ersetzen, keine Lambda-Änderung** (Lambda
liefert Wetterdaten weiter, harmlos/unbenutzt; Zip unverändert):
Alexa Developer Console → Skill «Meine Solaranlage» → Widget
«Markus» → Dokument durch `widget/widget-document.json` ersetzen →
Build → Send to Device (Echo Show 15). Vorschau:
`preview-markus-combo-v1.png` (1:1-Proportionen 328×552 dp).
V1 ist seit 25.12.2026 16:26 live installiert (Lambda
`markus-widget` eu-west-1, EventBridge alle 30 Min.); dieses Update
ist noch nicht installiert.

V1 (Phasenbau, Markus 25.12.2026): Schulferien Aargau,
Financials Accenture/EUR/USD, Next Trip + Ferien-Trip mit Countdown.
**Nicht in V1:** Kalender, Heizöl, Verkehr, ÖV – im Widget nur als
dezente «Phase 2»-Karte angedeutet.

Vorschau: `preview-markus-combo-v1.png` – echte Werte vom 25.12.2026,
12:15: 8° bewölkt Magden, Sa Nebel 11°/5°, So/Mo Regen, Weihnachtsferien
laufen (19.12.–3.1.), ACN $ 225.76 (-6.1 % / 30 Tage), 1 CHF = 1.081 €
(-1.8 %), 1 CHF = 1.156 $ (-3.9 %), Indien/Sansibar in 30 Tagen, Basel·Genf·New York in 39 Tagen.

## Datenquellen (per curl verifiziert 25.12.2026, alle ohne Key)
- Wetter: Open-Meteo, Magden 47.5268/7.8144 – OK.
- Kurse: Frankfurter `api.frankfurter.dev` (ECB-Referenzkurse) – OK,
  letzter Kurs 24.12.2026 (Feiertage). Alte Domain frankfurter.app
  leitet nur um, darum .dev im Code.
- Accenture: Yahoo Finance Chart-API – OK am 25.12.2026, aber
  **inoffiziell**: kann jederzeit blockieren, dann zeigt das Widget
  «–» statt Kurs, Rest läuft weiter. Stooq war am 25.12.2026 per
  Bot-Check blockiert und wird nicht genutzt.
- Schulferien: statische Liste in `lambda/config.js`, kantonale Wochen
  Aargau (Erziehungsrat/EDK, geprüft 25.12.2026): Weihnachten
  19.12.2026–3.1.2027, Frühling 10.–25.4.2027, Sommer 17.7.–8.8.2027,
  Herbst 2.–17.10.2027, Weihnachten 24.12.2027–9.1.2028.
  Sportferien legt die Gemeinde fest – in config.js ergänzen, sobald
  Magden bekannt. Trips ebenfalls in config.js editieren.

## Empfehlung: eigene Lambda, gleicher Skill
Neue Lambda-Funktion **`markus-widget`** (eu-west-1), getrennt von
`meine-solaranlage`, damit Solar/PostAuto/Tesla bei Fehlern unberührt
bleiben. Das Widget selbst kommt als zusätzliches Widget in den
bestehenden Skill «Meine Solaranlage» (Data-Store-Namespace `Markus`,
Key `status`, gleiches Muster wie Solar/Tesla).

## Schritte (einer nach dem anderen, auf Muse warten)
1. **AWS eu-west-1:** Lambda → Funktion erstellen → Name `markus-widget`,
   Runtime Node.js 20 oder neuer, Architektur x86_64.
2. `markus-widget-lambda.zip` hochladen (Upload from → .zip file) → Deploy.
3. **Konfiguration → Umgebungsvariablen** setzen (selber eintragen,
   nie in den Chat):
   - `ALEXA_USER_ID` = dieselbe wie in `meine-solaranlage`
   - `ALEXA_CLIENT_ID` / `ALEXA_CLIENT_SECRET` = Skill-Credentials von
     «Meine Solaranlage» (Developer Console → Skill → Build → Permissions
     bzw. dieselben Werte wie in der Solar-Lambda)
4. **Test:** Lambda → Test → Event `{}` → Ausführen. Erwartung:
   `{"ok":true,...}`, Log «Markus-Widget aktualisiert.»
5. **Zeitplan:** EventBridge → Regel alle 30 Minuten → Ziel Lambda
   `markus-widget`. (Wetter/Kurse brauchen nicht öfter.)
6. **Alexa Developer Console:** Skill «Meine Solaranlage» → Widgets →
   neues Widget «Markus» anlegen → Dokument durch
   `widget/widget-document.json` ersetzen → Speichern/Build →
   Send to Device. Datasource (`widget/widget-datasource.json`) nur
   für die Vorschau in der Console, live kommen die Daten per Data Store.
7. **Verifizieren:** Foto vom Echo an Muse: Kurse aktuell,
   Countdowns stimmen, nichts abgeschnitten/überlappend.

## Ehrliche Grenzen
- Gebaut + lokal getestet (Tests grün, APIs per curl geprüft),
  **Echo-Rendering unverifiziert** – erst Schritt 7 zeigt es.
- Yahoo-Kurs inoffiziell (siehe oben), Kurse ECB nur an Banktagen.
- Phase 2 später: Kalender (Google), Heizöl Migrol, Verkehr A3/A1/A2,
  ÖV-Störungen Aargau – je eigene Quelle, einzeln dazubauen.

## Update 26.12.2026 (2): Kurven per HTTPS statt data:-URI (V1.1)
Simulator-Befund: Datasource hatte acn/eur/usdSparkImg als
data:-URI (Zeilen 56-58), Kurven trotzdem leer – APL Image
rendert data:-URIs nicht, Bindung war korrekt (Textfelder
gleiche Bindung liefen). Fix: SparkImg ist jetzt eine
HTTPS-URL auf die Tesla-Lambda-Function-URL
(?spark=acn&c=FF5C6C&v=Werte, gleicher Endpunkt-Typ wie
Tesla-Icons, Werte in URL = Cache-Bust + exakte Daten).
Tesla-Lambda rendert PNG dynamisch (lambda/sparkpng.js).
Header-Stempel «Combo V1.1».
Install: 1) tesla-widget-lambda.zip in tesla-widget Deploy
(Spark-Endpunkt). 2) markus-widget-lambda.zip in
markus-widget Deploy -> Test {} (pusht HTTPS-URLs).
3) Markus widget-document.json + widget-datasource.json
ersetzen -> Build -> Simulator muss Kurven zeigen ->
Send Echo 15 und 10. Foto: V1.1 + Kurven ACN/EUR/USD.
