# Widget-Vorschau (Mock-Werte von heute Morgen, 09:34)

Dunkles Widget auf dem Echo Show 15, drei Karten nebeneinander:

```text
┌──────────────────────────────────────────────────────────────┐
│ ☀  Meine Solaranlage                              09:34     │
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐              │
│ │ PV          │ │ VERBRAUCH   │ │ NETZ        │              │
│ │ 2,11 kW     │ │ 0,65 kW     │ │ −1,46 kW    │              │
│ │ (gelb)      │ │ (blau)      │ │ (grün)      │              │
│ └─────────────┘ └─────────────┘ └─────────────┘              │
│ Heute: 0,84 kWh                 Einspeisung ins Netz (grün)  │
│ FusionSolar · Werte können bis 30 Min. verzögert sein        │
└──────────────────────────────────────────────────────────────┘
```

- Netz negativ und grün = Einspeisung. Bei Bezug: positiv und rot, z. B. `+0,90 kW`, „Bezug aus dem Netz“.
- Tippen auf das Widget öffnet den Skill im Vollbild: PV, Verbrauch, Netz, Tages-, Monats- und Gesamtertrag, Einnahmen heute in CHF.
- Ohne echte Kiosk-URL: `FUSIONSOLAR_MOCK=1` setzen, dann zeigt der Skill genau diese Mock-Werte.
