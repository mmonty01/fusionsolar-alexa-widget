# Live-Stand (Repo = Live)

Stand: 02.01.2027, von Markus live verifiziert («Es geht», 16:05 CET,
Echo Show 15, Model Y 54 % «Lädt gerade»).

## Live auf den Echo Shows

- **Tesla-Widget v10.4** (Stempel «Garage · Solar-Laden · v10.4»):
  Blitz blinkt beim Laden **und** Ladebalken pulsiert beim Laden
  (Model Y live gesehen 02.01.2027 16:05). Plug grün bei angesteckt,
  kein Icon wenn nicht angesteckt, Autos sichtbar.
  Fix: Ladebalken auf exakte Struktur von Commit 486ed88 (25.12.,
  Fix v2, damals live pulsierend) zurückgesetzt — ein Fill-Frame direkt
  im Track, Container-`when` «Lädt gerade» mountet beim Ladebeginn und
  startet die AnimateItem-Animation. Der Basis+Overlay-Umbau ab v5
  (bf02606) pulsierte live nie (Issue #5, jetzt geschlossen).
  Widget-Dokument im Repo mit Platzhalter `YOUR-LAMBDA-URL`
  (live steht dort die echte Tesla-Lambda-URL); Datasource live
  unverändert (Sample 28/86 nur Simulator, nicht deployen).
  Tesla-Lambda: v10-Stand (bar-Bilder enthalten, von v10.4 nicht
  benötigt, schadet nicht).
- **Markus Combo V1** (Stempel «Combo V1», Commit e578bc7): Schulferien,
  Financials mit Achsen/Tief-Hoch (30 Tage), Next Trip. Sparkline-Kurven
  fehlen live (data-URI rendert APL nicht) → Pendenz als Issue #4.

## Pendenzen (nur Issues, später checken)

- Markus Kurven V1.1: Issue #4.
- Model X km heute/Woche/Monat: Issue #2 (NAS push.py Diagnose-Fix).
- Solar-Widget FusionSolar-Ausfall: Issue #1.
- Tesla Ladebalken-Puls: Issue #5, mit v10.4 live behoben, geschlossen.
