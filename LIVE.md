# Live-Stand (Repo = Live)

Stand: 26.12.2026, von Markus bestätigt («Mach commit gleich wie live und
Pendenzen als Issues, die wir später checken»). Nichts davon ist neu deployt;
dieser Commit macht das Repo nur gleich wie die Geräte.

## Live auf den Echo Shows

- **Tesla-Widget v9** (Stempel «Garage · Solar-Laden · v9», Commit e74afee):
  Blitz blinkt beim Laden (Model X live gesehen 26.12. 12:14), Plug grün bei
  angesteckt, kein Icon wenn nicht angesteckt, keine grauen Boxen.
  Ladebalken pulsiert **nicht** sichtbar → Pendenz als Issue.
- **Markus Combo V1** (Stempel «Combo V1», Commit e578bc7): Schulferien,
  Financials mit Achsen/Tief-Hoch (30 Tage), Next Trip. Sparkline-Kurven
  fehlen live (data-URI rendert APL nicht) → Pendenz als Issue #4.

## Zurückgenommen (war committed, nie live)

- Tesla v10 (318fd1d): Balken-Basis Opacity 1 + v10-Stempel.
- Markus V1.1 (583a368): Kurven als HTTPS-PNG über Tesla-Lambda
  (`?spark=`-Endpunkt; in der Tesla-Lambda hier enthalten, live noch nicht
  deployt, live antwortete `?spark=` mit 401).

## Pendenzen (nur Issues, später checken)

- Tesla Ladebalken-Puls: neues Issue (Balken als Image statt Container,
  gleicher Mechanismus wie Blitz; Blitz nicht anfassen).
- Markus Kurven V1.1: Issue #4.
- Model X km heute/Woche/Monat: Issue #2 (NAS push.py Diagnose-Fix).
- Solar-Widget FusionSolar-Ausfall: Issue #1.
- Ø-Stats abgeschnitten: Issue #3, live behoben gesehen (Ø21.4/Ø16.8 voll
  sichtbar 26.12.), wird geschlossen.
