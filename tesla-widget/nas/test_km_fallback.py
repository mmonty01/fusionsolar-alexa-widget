#!/usr/bin/env python3
"""Tests fuer den km-Fallback in push.py (ohne DB, ohne MQTT).
Lauf: python3 test_km_fallback.py"""
import importlib.util
import os
import sys
from datetime import date

spec = importlib.util.spec_from_file_location(
    "push", os.path.join(os.path.dirname(os.path.abspath(__file__)), "push.py"))
push = importlib.util.module_from_spec(spec)
spec.loader.exec_module(push)
push.km_all_from_db = lambda: None  # DB aus: nur Fallback testen

def run(hist, odo, today):
    push.cars = {"2": {"display_name": "Model Y", "model": "Y",
                       "odometer": str(odo), "battery_level": "80"}}
    state = {"2": {"odo": dict(hist), "over80_since": None}}
    c = push.enrich(state, today=today)[0]
    return c["km_today"], c["km_week"], c["km_month"]

# 1) So 20.12.2026: 33 km gefahren (Sa 10000 -> So 10033).
#    Mo 21.12.2026, nicht gefahren: Heute 0, Woche 0 (Montag-Reset),
#    Monat 33 (Sonntagsfahrt bleibt im Dezember).
hist = {"2026-12-19": 10000.0, "2026-12-20": 10033.0}
assert run(hist, 10033.0, date(2026, 12, 20)) == (33.0, 33.0, 33.0)
assert run(hist, 10033.0, date(2026, 12, 21)) == (0.0, 0.0, 33.0)

# 2) Woche Di summiert Mo+Di: Mo +20, Di +30 -> Heute 30, Woche 50,
#    Monat 33 (So) + 50 = 83.
hist = {"2026-12-19": 10000.0, "2026-12-20": 10033.0,
        "2026-12-21": 10053.0}
assert run(hist, 10083.0, date(2026, 12, 22)) == (30.0, 50.0, 83.0)

# 3) Monatserster Reset: Do 31.12.2026 Stand 10100, Fr 01.01.2027
#    nicht gefahren -> Monat 0; Sa 02.01. +10 -> Monat 10, Woche
#    (seit Mo 28.12.) zaehlt die Dezember-km der Woche mit.
hist = {"2026-12-27": 10033.0, "2026-12-31": 10100.0}
assert run(hist, 10100.0, date(2027, 1, 1)) == (0.0, 67.0, 0.0)
hist["2027-01-01"] = 10100.0
assert run(hist, 10110.0, date(2027, 1, 2)) == (10.0, 77.0, 10.0)

# 4) Kein Stand vor Periodenstart (frische Installation): fruehester
#    Stand in der Periode ist die Basis, kein None/0-Fehler.
assert run({}, 5000.0, date(2026, 12, 21)) == (0.0, 0.0, 0.0)
assert run({"2026-12-21": 5000.0}, 5012.0, date(2026, 12, 22)) == (12.0, 12.0, 12.0)

print("alle Tests gruen: So->Mo (0/0/33), Di-Woche (30/50/83), "
      "Monatserster-Reset, frische Installation")

# 5) DB-Matching: MQTT-id != DB-car_id (X in DB unter id 3, Name
#    "Markus' Model X Plaid", Modell X, Odo 10000; Y ohne Name id 1).
db = [{"id": "1", "name": None, "model": "Y", "km": [0.0, 100.0, 200.0], "odo": 50000.0},
      {"id": "3", "name": "Markus' Model X Plaid", "model": "X", "km": [12.0, 80.0, 340.0], "odo": 10000.0}]
push.km_all_from_db = lambda: db
push.cars = {"1": {"model": "Y", "odometer": "50000", "battery_level": "54"},
             "2": {"display_name": "Markus' Model X Plaid", "model": "X",
                   "odometer": "10000", "battery_level": "62"}}
out = push.enrich({}, today=date(2026, 12, 25))
by_model = {c["model"]: c for c in out}
assert (by_model["X"]["km_today"], by_model["X"]["km_week"], by_model["X"]["km_month"]) == (12.0, 80.0, 340.0), by_model["X"]
assert (by_model["Y"]["km_week"], by_model["Y"]["km_month"]) == (100.0, 200.0)
assert by_model["X"]["_log"]["mqtt_id"] == "2" and by_model["X"]["_log"]["db_id"] == "3"

# 6) DB zeigt 0, Odometer-Fallback bewegt sich -> Fallback gewinnt.
db[1]["km"] = [0.0, 0.0, 0.0]
push.cars = {"2": {"display_name": "Markus' Model X Plaid", "model": "X",
                   "odometer": "19620", "battery_level": "62"}}
state = {"2": {"odo": {"2026-12-24": 10000.0}, "over80_since": None}}
c = push.enrich(state, today=date(2026, 12, 25))[0]
assert c["km_today"] == 27.0 and c["km_month"] == 27.0, c
print("DB-Matching + Fallback-gewinnt Tests gruen")

# 7) X-Fall live 25.12.: positions.odometer fehlt (pos-km None),
#    drives.distance NULL, aber start_km/end_km vorhanden ->
#    km aus drives-Summe/Spanne, Diagnose-Zaehler im Log.
#    Spalten: id,name,model,pos d/w/m,drv d/w/m,odo,span d/w/m,
#    pos_m,pos_odo_m,odo_min_m,odo_max_m,drv_m,drv_dist_m,
#    last_drv,last_pos,drv_all,pos_odo_all
row_x = ["2", "Markus' Model X Plaid", "X", None, None, None,
         "0", "45.5", "120.0", None, "0", "45.5", "120.0",
         "300", "0", None, None, "4", "0",
         "2026-12-24 18:30:00+01", "2026-12-25 12:00:00+01", "40", "0"]
spec.loader.exec_module(push)  # frisch: Monkeypatches oben zuruecksetzen
push._db_query = lambda sql: [row_x]
db = push.km_all_from_db()
assert db[0]["km"] == [0.0, 45.5, 120.0], db
assert db[0]["diag"]["drv_m"] == 4 and db[0]["diag"]["drv_dist_m"] == 0
assert db[0]["diag"]["pos_odo_m"] == 0 and db[0]["diag"]["last_drv"].startswith("2026-12-24")
push.km_all_from_db = lambda: db
push.cars = {"2": {"display_name": "Markus' Model X Plaid", "model": "X",
                   "odometer": "10000.2", "battery_level": "62"}}
c = push.enrich({}, today=date(2026, 12, 25))[0]
assert (c["km_week"], c["km_month"]) == (45.5, 120.0), c
assert c["_log"]["diag"]["drv_m"] == 4
print("X-Null-distance/Spanne + Diagnose Tests gruen")
