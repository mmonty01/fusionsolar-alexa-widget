## Fix v10 26.12. – exakte v6-Iconlogik zurueck, nur Balken-Basis separat
Live v9 Echo 15: Model X 65 % «Lädt gerade», KEIN Blitz. Diff
v6 (333e4db, Blitz live sichtbar) vs v9 semantisch: Icon-Logik
identisch, nur IDs V6->V9, Cache bolt v6->v9/plug v8->v11/
transparent v2->v5, Stempel, plus rootV9-ID-Rest aus v7.
v10 = Dokument aus exaktem v6-Stand: Bolt-/Plug-Knoten
byte-identisch zu v6 (IDs SymbolV6, Cache bolt v6/plug v8/
transparent v2, AnimateItem 700ms/repeat 1e6/reverse/0.35->1,
kein root-ID, kein handleTick/Sequential/blinkPhase).
Einzige Aenderungen vs v6: Stempel «v10» + Ladebalken-Basis
opacity konstant 1 statt 0.35 beim Laden (Puls-Overlay separat
darueber wie v6, nur ladend farbig; Basis wird nie gedimmt/
versteckt, Blitz nicht angefasst). Lambda-Zip unveraendert mit
Spark-Endpunkt (?spark=, sparkpng.js).
Selbst geprueft vor Uebergabe: Icon-Endpunkte live GET
bolt-yellow&v=6 / plug-green&v=8 / transparent&v=2 = 200
image/png, 480x480 dekodierbar (transparent Alpha 0);
?spark= live noch 401 (Spark-Lambda live noch nicht deployt,
Zip enthaelt ihn). Dokument-Logik alle 3x3 Zustands-Kombos
beide Autos + DS-vor-Sample + Simulator-Sample exakt
(car1 kein Icon, car2 Plug) in Tests simuliert. Tests 15/15
gruen inkl. Spark-Endpunkt-Test. Vorschau preview-tesla-v10.png
(= v6-Vorschau, Icons identisch).
Install: 1) Lambda-Zip Deploy (Spark). 2) Dokument ersetzen
Build. 3) Datasource optional (Simulator). Send Show 15 UND 10.
Foto: «v10» + Blitz beim Laden. NICHT live verifiziert.

## Anim-Fix v9 26.12. – exakter frueherer Blink-Mechanismus zurueck
Markus: Blinken ging live frueher (Model Y). Git-Vergleich
(f41beeb..333e4db/v6): Mechanismus war immer gleich – direktes
AnimateItem im Komponenten-onMount, sequencer AM Command,
duration 700, repeatCount 1000000, repeatMode reverse, opacity
0.35->1, Komponenten-opacity konstant 1, kein Dokument-onMount,
kein handleTick. v7 (e578bc7) aenderte fuenf Dinge gleichzeitig:
Sequential-Wrapper (sequencer verschoben), Dokument-onMount
Parallel doppelt, handleTick+SetValue, opacity an blinkPhase
gebunden, 600ms/10000/easing linear/from 0.15. Ergebnis live:
Blitz weg. Wahrscheinlichste Ursache: gebundene opacity
(blinkPhase) + AnimateItem treiben dieselbe Property, Phase
undefiniert/stuck -> unsichtbar; Sequential-Wrapper im Widget-
onMount zusaetzlich unbewiesen. v9 stellt exakt den frueheren
Command wieder her (Blitz + Balken-Puls-Overlay wie v6, Basis
gedimmt 0.35 beim Laden), State-/Source-Logik von v8 bleibt
(Plug korrekt, DS strikt). Stempel v9, IDs SymbolV9, Cache
bolt v9/plug v11/transparent v5. Lambda-Zip unveraendert mit
Spark-Endpunkt. Tests 14/14 + Spark-Test gruen, Vorschau
preview-tesla-anim-v9.png. Install: Lambda-Zip Deploy,
Dokument ersetzen Build, Datasource ersetzen, Send Show 15
UND 10. Foto/Video: v9 + Blitz/Balken blinken beim Laden.
Ehrlich: v6 hatte denselben Command und blinkte um 11:45
sichtbar nicht – ob es nach Send/Neumount wieder blinkt,
zeigt nur Live; sichtbar bleibt Blitz in jedem Fall (opacity 1).

## Anim-Fix v8 26.12. 11:53 – v7 versteckte Blitz live, Animation raus
Live v7 Echo 15: Model X 64 % «Lädt gerade», Blitz WEG, nichts
blinkt, Solar-Banner «warte auf Daten» (Lambda-Neustart, Cache leer).
AnimateItem + handleTick sind auf diesem Geraet nicht sicher –
sie haben das Icon versteckt statt zu blinken. v8: KEINE Animation
mehr (kein AnimateItem, kein handleTick, kein onMount, kein
Puls-Overlay). Blitz statisch sichtbar beim Laden (opacity
zustandsgebunden 1, wie v6 live bewiesen), Plug statisch
angesteckt, kein Icon nicht angesteckt, Ladebalken immer voll
sichtbar (opacity 1, nie gedimmt). Blinken bewusst geopfert fuer
Sichtbarkeit. Stempel v8, IDs SymbolV8, Cache bolt v8/plug v10/
transparent v4. Lambda-Zip enthaelt zusaetzlich Markus-Spark-
Endpunkt (?spark=, lambda/sparkpng.js). Tests 14/14 + Spark-
Endpunkt-Test gruen. Vorschau preview-tesla-anim-v8.png.
Install 3 Schritte, kein NAS: 1) Lambda-Zip Deploy (Spark-
Endpunkt neu). 2) Dokument ersetzen -> Build. 3) Datasource
ersetzen -> Send Show 15 UND 10. Foto: v8 + Blitz sichtbar beim
Laden, Balken voll, kein Plug wenn nicht angesteckt.

## Spark-Endpunkt 26.12.2026 – Markus-Kurven per HTTPS
GET ?spark=acn|eur|usd&c=RRGGBB&v=Werte liefert Sparkline-PNG
(600x56, lambda/sparkpng.js, ohne Auth wie ?img=, Werte in URL =
Cache-Bust). Grund: APL Image rendert data:-URIs nicht
(Markus-Simulator: SparkImg in Datasource, Kurven leer).
Lambda-Zip enthaelt Spark-Endpunkt + Tesla v8 (siehe unten).

## Anim-Fix v7 26.12. 11:46 – Blitz/Balken statisch auf Echo 15
Live v6: Blitz da, aber keine Animation (Blitz + Ladebalken statisch).
AnimateItem ist fuer Widgets dokumentiert unterstuetzt, lief aber
nicht. Zwei Mechanismen parallel (Doppel-Redundanz):
(1) AnimateItem korrekt: in Sequential-Wrapper mit Sequencer
(Amazon-Tipp), zusaetzlich Dokument-onMount Parallel fuer alle 4
Animationen, repeatCount 10000 statt 1000000, from 0.15, 600ms.
(2) handleTick-Fallback: Root bind blinkPhase, Tick alle 600ms
SetValue toggelt 1/0, Blitz/Balken-Overlay opacity gebunden
(1 / 0.25). Tick-Commands laufen in fast mode, unabhaengig von
AnimateItem. Sichtbar nur beim Laden (Source/BG transparent sonst).
Stempel v7, IDs SymbolV7, Cache bolt v7/plug v9/transparent v3.
Tests 14/14 inkl. Tick-Toggle + Sequential-Struktur.
Vorschau preview-tesla-anim-v7.png (beide Phasen).
Install 3 Schritte, kein NAS: 1) Lambda-Zip Deploy (Code
unveraendert). 2) Dokument ersetzen -> Build. 3) Datasource
ersetzen -> Send Show 15 UND 10. Foto/Video: v7 + Blitz und
Balken blinken beim Laden. Ehrlich: live noch zu beweisen,
welcher Mechanismus auf dem Geraet greift.

## Plug-Fix v6 26.12. 11:33 – graue Boxen im Simulator
Simulator v5: graue Box um Plug (Model Y 86 % «Angesteckt») und
leere graue Box bei Model X 28 % «Nicht angesteckt». Zwei Ursachen:
(1) `assets/transparent.png` / Lambda-`transparent` war KORRUPT
(68 Byte, Broken Data Stream) -> Simulator zeigt Grau-Platzhalter
fuer fehlgeschlagenes Bild; das transparente Overlay liegt ueber
Plug/leerem Slot. (2) Symbol-Images hatten Diagnose-Pillen-
Hintergrund #063B2A/#3A2E00 + borderRadius (v3).
Fix v6: valides transparent PNG 480x480 RGBA Alpha 0 (gleiches
Format wie Bolt/Plug), Cache-Bust transparent&v=2 (altes kaputtes
Bild sonst bis 24h gecacht), Symbol-Images OHNE backgroundColor/
borderRadius, Stempel v6, IDs SymbolV6, Cache bolt v6/plug v8.
v5-Logik unveraendert (immer gemountet, kein when, Balken-Puls).
Tests 13/13 inkl. PNG-Dekodierung (CRC+Inflate) aller Icons +
kein Hintergrund an Symbolen. Vorschau preview-tesla-plug-fix-v6.png
(3 Simulator-Zustaende, keine Boxen).
Install 3 Schritte, kein NAS: 1) Lambda-Zip Deploy (transparent
PNG neu – PFLICHT, sonst bleibt Grau). 2) Dokument ersetzen ->
Build. 3) Datasource ersetzen (unveraendert) -> Simulator: kein
Grau bei Model X, Plug ohne Box bei Model Y, Send Show 15 UND 10.
Foto: v6 + keine grauen Boxen.

## Plug-Fix v5 26.12. 11:25 – Icons stale nach Zustandswechsel
Live Echo 15 v4: Model X 58 % «Lädt gerade» ohne Blitz/Blinken,
Model Y 80 % «Nicht angesteckt» mit grünem Plug. Texte aktuell,
Icons im alten Zustand. Ursache: APL `when`/onMount wird bei
DataStore-Updates nicht neu evaluiert, nur gebundene Properties.
Fix v5: Icon-Stack immer gemountet, KEIN `when`. Plug-Bild
opacity/source/background gebunden an «Angesteckt», Blitz-Bild
darüber source gebunden an «Lädt gerade» (sonst transparent PNG,
neu in Lambda), AnimateItem blinkt immer, sichtbar nur mit
Blitz-Source. Ableitung strikt pro Auto aus StateText (Flag nur
wenn State leer); DataStore vorhanden (updatedAt) = kein
Sample-Fallback. Stempel v5, IDs SymbolV5, Cache bolt v5/plug v7.
Ladebalken: Basis gedimmt + animiertes Puls-Overlay nur
beim Laden (transparent sonst), ebenfalls ohne `when`.
Tests 12/12 inkl. alle 3x3 Zustands-Kombos beide Autos +
Live-Bug-Szenario + Simulator-Sample. Vorschau
preview-tesla-plug-fix-v5.png.
Install 3 Schritte, kein NAS: 1) Lambda-Zip Deploy (transparent
PNG neu). 2) Dokument ersetzen -> Build. 3) Datasource ersetzen
-> Simulator Plug bei Model Y, Send Show 15 UND 10. Foto: v5 +
Blitz blinkend bei ladendem Auto, kein Plug wenn nicht angesteckt.
Zustandswechsel danach ohne Neustart prüfen (Auto umstecken).

## Plug-Fix v4 26.12. – Simulator zeigt auch keinen Plug (Code-Ursache gefunden)
Simulator-Screenshot v3: Model Y 86 % «Angesteckt», kein Plug.
Ursache: In der Alexa Console liegt als Datasource noch ein ALTES
Sample (28 %/86 %, 16:52) OHNE `carXChargeIcon` – das Feld gibt es
erst seit 25.12. abends. Das Icon-`when` hing nur an diesem Feld,
also Simulator = kein Plug. Unsere `widget-datasource.json` im
Paket war neuer, wurde aber nie in die Console uebernommen
(bisher nur Dokument ersetzt). Gleicher Mechanismus kann Show 15
treffen, falls dort ein alter DataStore-Stand ohne Feld gerendert wird.
Fix v4: Icon wird aus `carXStateText` abgeleitet («Angesteckt» =
Plug, «Lädt gerade» = Blitz), Feld existiert in ALLEN Datenstaenden;
`carXChargeIcon` bleibt als Zusatz. DataStore hat Prioritaet vor
Sample (live «Nicht angesteckt» zeigt nie Sample-Plug).
Versionsstempel «v4», IDs ChargeSymbolV4, Cache plug v6/bolt v4.
Datasource-Datei auf Simulator-Szenario MIT neuen Feldern gebracht.
Ladebalken: Basis gedimmt + animiertes Puls-Overlay nur
beim Laden (transparent sonst), ebenfalls ohne `when`.
Tests 12/12 inkl. Ausdruck-Simulation: altes Sample ohne Icon ->
Plug sichtbar; ladend -> Blitz+Animation; DS nicht angesteckt ->
kein Icon. Vorschau preview-tesla-plug-fix-v4.png (aus echter
Dokument-Logik evaluiert).
Install 3 Schritte, kein NAS:
1) Lambda-Zip Deploy (Code unveraendert, frisch gepackt).
2) Dokument ersetzen -> Build.
3) **Datasource in Console ebenfalls ersetzen**
   (widget/widget-datasource.json) -> Simulator muss Plug zeigen,
   dann Send an Show 15 UND 10. Foto: «v4» oben + Plug?

## Plug-Fix v3 26.12. – Echo Show 15 zeigt Plug nicht, Echo 10 schon
Nach Neustart, Widget entfernen/neu, 2× Send: Show 15 kein Plug,
Show 10 ok. Verdacht: (1) Show 15 cached altes Dokument, oder
(2) infinite AnimateItem from=1→1 rendert auf Show-15-APL unsichtbar.
Fix v3: sichtbarer Versionsstempel «Garage · Solar-Laden · v3»,
neue Komponenten-IDs ChargeSymbolV3, Cache-Bust plug v5/bolt v3,
Animation NUR noch beim Blitz (Plug ohne AnimateItem), Icon 24×28dp
mit dunkelgrünem Hintergrund (sichtbar auch falls PNG nicht lädt).
Tests 10/10 inkl. Layout Show15 schmal vs Show10.
Install: 1) Lambda-Zip Deploy (unveränderter Code, frisch gepackt).
2) Dokument ersetzen → Build → Send an Show 15 UND 10.
**Foto-Check: steht «v3» oben?** Nein = altes Dokument gecached.
Ja + Plug da = gelöst. Ja + kein Plug = APL-Renderproblem Show 15.

## Backlog-Fix 25.12. 16:48 – Ø-Wert abgeschnitten (nicht deployt)
Foto Model Y: «Heute 42 km · Woche 234 km · Monat 266 km · Ø1…»,
Total überlappt. Fix bereit, Installation Backlog (Markus: «ev in
backlog auf git»): Stats-Zeile gekürzt «Heute 42 · Woche 234 ·
Monat 266 km · Ø16.8» (km nur einmal), Schrift 11→10 dp, Total
klein rechts als «Σ 66'420 km». Vorschau
`preview-tesla-stats-fix.png`, Tests 8/8 grün.
Install wenn gewünscht: 1) `tesla-widget-lambda.zip` in Lambda
`tesla-widget` (eu-west-1) hochladen → Deploy. 2)
`widget/widget-document.json` in Alexa Console Tesla-Widget
ersetzen → Build → Send to Device. Kein NAS.

# Tesla-Widget Update 25.12.2026 – Installation (Preview zuerst freigeben)

## Fix 25.12. 14:03 – Lade-Blitz rendert live nicht
Foto: Model X 62 %, «Lädt gerade», aber kein gelbes ⚡ neben %.
Ursache: APL-Font-Glyph ⚡ rendert auf Echo Show 15 nicht
(AnimateItem ggf. ebenfalls ignoriert, wie PostAuto-Blinken).
Fix: gelber Blitz ist jetzt PNG `assets/bolt-yellow.png`,
eingebettet in `lambda/images.js`, ausgeliefert via
`?img=bolt-yellow` wie `plug-green`, Widget-`Image` 20×24 dp
dezent neben %, AnimateItem Opacity auf Bild + Progress-Balken.
Falls Animation ignoriert wird, bleibt Blitz statisch gelb sichtbar.
**Install nur:** 1) neue `tesla-widget-lambda.zip` in Lambda
`tesla-widget` hochladen → Deploy. 2) `widget/widget-document.json`
in Alexa Console Tesla-Widget ersetzen → Build → Send to Device.
Kein NAS, keine Env/Secrets ändern. Lambda vor Widget, sonst fehlt Bild.

Neu (Korrekturen 25.12., Markus-Feedback): kein Stecker-Emoji,
kein Rahmen um die Prozentzahl. Dezent neben der Prozentzahl:
beim Laden ein gelbes ⚡, das blinkt/pulsiert, UND der
Batterie-Progress-Balken pulsiert mit (APL `AnimateItem`,
Opacity, 700 ms, reverse; Balken-Füllung 0.35↔1, nur beim
Laden). Angesteckt aber nicht ladend: dezentes grünes
Plug-Symbol (eigenes Linien-Icon, `assets/plug-green.png`,
14 dp, statisch, Balken statisch). Nicht angesteckt: kein
Symbol, Balken statisch. Das Plug-Icon wird wie die Auto-Fotos
über die Tesla-Lambda ausgeliefert
(`?img=plug-green`, PNG in `lambda/images.js` eingebettet) –
APL-`Image` mit dieser URL, kein Emoji/Glyph nötig.
Vergleichs-Vorschau: `preview-tesla-angesteckt.png`
(Model X angesteckt/grüner Plug, Model Y ladend/gelbes ⚡ +
heller Balken als Blink-Andeutung). km-Schrift grösser: Reichweite 9.5→12 dp,
Heute/Woche/Monat 9→11 dp. km-Fallback-Fix (Monat) ist im
`nas/push.py` enthalten. Neu 25.12. nachmittags: **Total-km**
klein grau rechts in der Heute/Woche/Monat-Zeile
(«Total 38'450 km», Werte in der Vorschau sind Beispiele).
Quelle: TeslaMate-MQTT `teslamate/cars/<id>/odometer` (km),
war schon in der push.py-Whitelist und in der Lambda-Sanitize-
Liste; `nas/push.py` sendet ihn jetzt als Zahl, die Lambda
formatiert `totalKmText`, ohne Wert «Total – km».
**Nichts davon ist installiert.**

## Antwort Solar-Banner
Ja, das ist ein Lambda-Update – genauer zwei Lambdas:
Die Solar-Lambda meldet den Live-Überschuss an die Tesla-Lambda,
die ihn ins Banner schreibt. Paket liegt seit 20.12. bereit
(`solar-lambda.zip` hier beigelegt), wurde aber nie installiert,
darum steht im Tesla-Widget noch «Solar live: warte auf Daten».
Das Solar-Widget links zeigt PV/Verbrauch/Netz bereits live –
nur die Weitergabe ans Tesla-Banner fehlt.

## Schritte (einer nach dem anderen, auf Muse warten)
1. **Tesla-Lambda (AWS, eu-west-1, Funktion `tesla-widget`):**
   `tesla-widget-lambda.zip` hochladen → Deploy. Keine neuen
   Env-Variablen, keine Secrets ändern.
2. **Alexa Developer Console:** Skill «Meine Solaranlage» →
   Widget Tesla → Dokument durch `widget/widget-document.json`
   ersetzen → Speichern/Build → Send to Device.
   (Datasource nur für die Vorschau, nicht nötig live.)
3. **Solar-Lambda (AWS):** `solar-lambda.zip` in der Solar-Funktion
   hochladen → Deploy. Dann Konfiguration → Umgebungsvariablen:
   - `TESLA_LAMBDA_URL` = https://YOUR-LAMBDA-URL/
   - `TESLA_PUSH_SECRET` = exakt derselbe Wert wie `PUSH_SECRET`
     in der Tesla-Lambda (selber eintragen, nie in den Chat).
4. **Optional Solar-Widget:** Dokument durch
   `solar-widget-document.json` ersetzen (neue Zeile
   «Eigenverbrauch heute»), Build, Send to Device.
5. **NAS km-Fix (Synology, Projekt `teslamate2`):**
   `nas/push.py` nach `docker/teslamate/widget-push/push.py`
   kopieren (ersetzen). Prüfen, ob `DATABASE_PASS` in der
   docker-compose.yml noch ein Platzhalter ist – falls ja, durch
   dasselbe Passwort wie beim `teslamate`-Service ersetzen
   (nicht in den Chat). Projekt neu erstellen, **Volumes behalten**.
   Log `widget-push`: `push ok` muss erscheinen; `km-DB fehler`
   = DB-Zugang prüfen, km kommen solange aus dem Fallback.
   **Fix 25.12. 12:16 live:** Log zeigte `push ok 200`, aber
   `km-DB fehler: No module named 'psycopg2'` – das Container-Image
   hat kein psycopg2. `push.py` enthält jetzt einen eigenen
   PostgreSQL-Client nur mit Python-Stdlib (SCRAM-SHA-256/MD5/
   Cleartext, gegen Mock-Server getestet, `nas/test_pg_client.py`).
   **Kein Image-Rebuild, kein Dockerfile, keine YAML-Änderung nötig:**
   nur `push.py` erneut ersetzen und Projekt `teslamate2` mit
   bestehender YAML neu erstellen (Volumes behalten) bzw.
   Container `teslamate2-widget-push-1` neu starten. Danach im
   Protokoll: `push ok` ohne `km-DB fehler`-Zeile, Monat-km aus DB.
   **Fix 25.12. 12:45 (Model X km 0 trotz Fahrten):** Log zeigte
   `push ok 200 [None, "Markus' Model X Plaid"]`, Widget X
   Heute/Woche/Monat 0, Y Woche 191/Monat 224. Ursache im Code:
   `push.py` nahm die MQTT-id (`teslamate/cars/<id>/…`) blind als
   DB-`car_id` für `positions` an und loggte nur Namen; erstes Auto
   (Y) hat keinen `display_name`. Ist ein Auto in TeslaMate unter
   anderer `car_id` geführt (neu angelegt/umnummeriert) oder fehlen
   `positions.odometer`-Werte, bleibt die Differenz 0. Neuer
   `push.py`: eine DB-Abfrage über alle `cars` (id/name/model),
   km je Periode = max(`positions`-Odometer-Differenz,
   `drives.distance`-Summe), Matching MQTT→DB über Name exakt,
   dann Modell + nächster Odometer, dann id ohne Modell-
   Widerspruch, dann Odometer-Nähe; DB-0 fällt nie unter den
   State-Odometer-Fallback. Log neu:
   `push ok 200 [{'mqtt_id': …, 'db_id': …, 'name': …, 'model': …,
   'odo': …, 'km': [heute, woche, monat]}, …]` (keine VIN/Standort/
   Secrets). **Reinstall nur dieser Schritt:** neue `nas/push.py`
   in `docker/teslamate/widget-push/` ersetzen, Projekt
   `teslamate2` mit bestehender YAML neu erstellen, **Volumes
   behalten** (kein Build/YAML/Lambda/Widget nötig), ca. 5 Min
   warten, Protokoll + Echo prüfen: X-km > 0 und `db_id` im Log
   zeigt die echte Zuordnung.
   **Fix 25.12. 13:07 (X immer noch 0, `db_id` korrekt, kein
   DB-Fehler):** Zuordnung war richtig, also liefern `positions`
   und `drives` fürs X im Monat 0/NULL (z. B. `distance` NULL,
   `positions.odometer` fehlt, oder Fahrten vor Monatsbeginn).
   Neuer `push.py`: km = max(positions-Diff, drives-Summe mit
   `coalesce(distance, end_km-start_km)` und `end_date`-Grenze,
   drives-Spanne `max(end_km)-min(start_km)`) plus Diagnose im
   Log je Auto: `'diag': {'pos_m', 'pos_odo_m', 'odo_min_m',
   'odo_max_m', 'drv_m', 'drv_dist_m', 'last_drv', 'last_pos',
   'drv_all', 'pos_odo_all'}` (Monats-Zähler, letzte Fahrt/
   Position, kein Standort). Reinstall wie oben nur `push.py`
   ersetzen + Projekt neu erstellen, Volumes behalten. Log
   lesen: `drv_m>0` aber km 0 = distance/start_km fehlen;
   `drv_m=0` + `last_drv` vor Dezember = im Monat wirklich
   keine Fahrt in TeslaMate; `pos_odo_m=0` = positions ohne
   Odometer fürs X.
6. **Verifizieren (5–10 Min warten, Foto an Muse):**
   Banner zeigt echten Überschuss statt «warte auf Daten»;
   laden = gelbes ⚡ blinkt neben % und Progress-Balken pulsiert, angesteckt/fertig = dezentes grünes Plug-Symbol + Balken statisch, nicht angesteckt = kein Symbol, kein Rahmen um %;
   km-Schrift grösser; Monat nicht mehr 0 (Model Y mind. 33);
   Total-km rechts in der Stats-Zeile plausibel (echter
   Kilometerstand, nicht die Beispielwerte der Vorschau).

## Ehrliche Einschränkung Blinken
APL-Widgets unterstützen `AnimateItem` offiziell, aber beim
PostAuto-Widget hat das Blinken auf dem Echo Show 15 in der
Praxis nie sichtbar funktioniert. Ob Pulsieren hier läuft,
zeigt erst der Live-Test in Schritt 6 – vorher nur «gebaut,
nicht verifiziert». Falls es nicht pulsiert: gelbes ⚡ und Balken bleiben statisch
sichtbar, Funktion geht nicht verloren. Das ⚡-Zeichen in der APL-Schrift renderte live nicht (Foto 14:03), darum sind Blitz und grünes
Plug-Symbol PNG-Bilder über die Lambda-URL (wie die
Auto-Fotos, die live funktionieren), darum kein Glyph-Risiko;
nur die Lambda muss dafür zuerst deployt sein (Schritt 1 vor
Schritt 2, sonst fehlt das Icon bis zum Deploy).
Fix 25.12.2026: gelbes ⚡ war in der Vorschau oben abgeschnitten. Vorschau-Blitz wird jetzt als Polygon mit Abstand im Symbolfeld gezeichnet (`render_preview_symbols.py`); im Widget-Dokument hat das ⚡-Textfeld eine feste Box (24×30 dp, lineHeight 1.4, Padding), die Symbol-Zeile 30 dp Höhe und das Plug-Icon 18 dp, damit live nichts clippt.

## Fix 25.12. 16:35 – Blitz immer noch unsichtbar (v2)
Foto Model Y 52 % «Lädt gerade», kein Blitz, Balken statisch, trotz
Lambda-Deploy + Widget-Dokument ersetzt + Build + Send to Device.
Bild-Endpunkt live geprüft (GET ?img=bolt-yellow = PNG 200),
PNG-Inhalt sichtbar (gelb, Alpha ok), Namespace Tesla/status und
Feldnamen korrekt. Verdacht: APL `when` mit Boolean-Compound
`((DS_Tesla && DS_Tesla.car2IsCharging) || ...)` rendert live nie
– schon das alte ⚡-Textsymbol hing an derselben Bedingung.
Fix v2: Lambda liefert String-Flag `carXChargeIcon` ('bolt'|'plug'|''),
Widget-`when` als Ternary auf String-Vergleich (gleiches Muster wie
alle funktionierenden Textfelder), eine Soc-Zeile statt zwei
Branches, Bild-URL mit Cache-Bust `&v=2`, Blitz 22×26 dp,
AnimateItem Opacity 0.35↔1 (statisch sichtbar falls ignoriert).
**Install:** 1) neue `tesla-widget-lambda.zip` → Lambda `tesla-widget`
Deploy. 2) neues `widget/widget-document.json` → Tesla-Widget
ersetzen → Build → Send to Device Echo Show 15. 3) nächsten
NAS-Push abwarten (≤5 Min), Foto prüfen. Kein NAS nötig.

## Plug-Fix 26.12.2026 (angesteckt idle, kein grüner Stecker)
Befund 08:36: Model Y 80% «Angesteckt», Blitz beim Laden ok, Plug fehlte.
Flag/Binding waren korrekt (`car2ChargeIcon='plug'`), Plug-Bild war aber
kleiner (18dp) und stark gepolstert und URL `plug-green&v=2` evtl. gecacht.
Fix: Plug eng zugeschnitten, 22×26dp wie Blitz, Opacity 1, Cache-Bust
`plug-green&v=3`, neues PNG in `lambda/images.js`. Tests 9/9 grün,
Vorschau `preview-tesla-plug-fix.png` (angesteckt/lädt/nicht angesteckt).
Installation: Lambda-Zip deployen, Widget-Dokument ersetzen, Build,
Send to Device, Foto prüfen. Nicht deployt.

## Plug-Fix v2 26.12.2026 (Echo Show 10 08:56, Plug weiter unsichtbar)
Befund: Plug-Fix v1 (Lambda + Dokument) installiert, Model Y 80%
«Angesteckt», kein Plug; Blitz beim Laden rendert. Endpunkt live
geprüft: GET ?img=plug-green&v=3 = 200 image/png, Hash = Asset,
also nicht Endpunkt/PNG korrupt. Verbleibende Unterschiede Bolt vs
Plug: (1) Bolt-Image hat onMount/AnimateItem, Plug war statisch;
(2) zwei separate Image-Komponenten mit when, Plug als zweite nach
when=false-Bolt; (3) Plug-PNG 332x473, 556 Farben, 15 KB vs Bolt
480x480, 3 Farben, 3 KB; (4) Foto war Echo Show 10 – ob das neue
Dokument per Send to Device auch dort ankam, ist unbewiesen.
Fix v2 (robust, Bolt-Mechanismus exakt wiederverwendet): EIN Image
pro Auto = die Bolt-Komponente (id carXChargeSymbol, 22x26dp,
onMount), Source per String-Ternary auf carXChargeIcon
(bolt -> bolt-yellow&v=2, plug -> plug-green&v=4), when = Flag
nicht leer, AnimateItem-from 0.35 nur bei bolt (Plug statisch).
Plug-PNG neu gezeichnet: 480x480 RGBA, 2 Farben, 2.1 KB, gleiches
Format wie Bolt. Kein Text-Glyph (⚡-Glyph rendert live nicht).
Tests 9/9 grün inkl. APL-Ausdruck-Simulation aller Zustände
(bolt/plug/leer x DataStore/payload), Vorschau
preview-tesla-plug-fix-v2.png. Nicht deployt.
Install: 1) tesla-widget-lambda.zip -> Lambda tesla-widget Deploy.
2) widget/widget-document.json ersetzen -> Build -> Send to Device
an BEIDE Geräte (Echo Show 15 UND Echo Show 10), Foto auf beiden
prüfen (Plug bei angestecktem Auto). Kein NAS nötig.
