#!/usr/bin/env python3
"""TeslaMate MQTT -> Lambda Push (laeuft als Container im teslamate2-Netz).
Abonniert teslamate/cars/#, sendet alle PUSH_INTERVAL_SEC (Default 300)
nur Whitelist-Felder per HTTPS an die Lambda Function URL.
KEIN Standort, KEINE VIN, KEINE Tokens verlassen das NAS.
State-Datei (Volume /state): Odometer-Tagesstaende fuer km heute/Woche/Monat
und >80%-seit-Tracking. Total-km: MQTT-Feld odometer
(teslamate/cars/<id>/odometer, km) ist in der Whitelist und wird
als Zahl an die Lambda gesendet (Anzeige 'Total … km'). Env: LAMBDA_URL, PUSH_SECRET (Pflicht),
MQTT_HOST=mosquitto, MQTT_PORT=1883, SOLAR_KW (optional, manuell),
CONSUMPTION_X=21.4, CONSUMPTION_Y=16.8 (Annahmen aus Vorschau v10).
km heute/Woche/Monat kommen aus der TeslaMate-DB (positions.odometer),
Env DATABASE_HOST=database, DATABASE_USER/PASS/NAME wie TeslaMate;
ohne DB Fallback auf State-Datei (Perioden Heute/Woche-ab-Montag/Monat,
nicht mehr 1/7/30 Tage rueckwaerts). SOLAR_KW wird nicht mehr gesendet
(Live-Ueberschuss meldet die Solar-Lambda direkt an die Tesla-Lambda)."""
import base64, hashlib, hmac, json, os, socket, struct, sys, time, urllib.request
from datetime import date, timedelta

FIELDS = ["display_name","model","state","battery_level","usable_battery_level",
  "rated_battery_range_km","charging_state","charger_power","plugged_in",
  "odometer","version","update_available","charge_limit_soc"]
cars, dirty = {}, True
STATE = "/state/state.json"
_last_db_error_log = 0.0  # DB-Fehler hoechstens 1x/Stunde loggen

def _log_db_error(detail):
    """Klarer, gedrosselter DB-Fehler im widget-push-Log. Nie das Passwort loggen."""
    global _last_db_error_log
    now = time.time()
    if now - _last_db_error_log < 3600:
        return
    _last_db_error_log = now
    msg = str(detail)
    pw = os.environ.get("DATABASE_PASS")
    if pw:
        msg = msg.replace(pw, "***")
    print("km-DB fehler:", msg[:300],
          "- DATABASE_PASS in docker-compose.yml pruefen "
          "(Platzhalter ersetzt? gleiches Passwort wie TeslaMate?)",
          "- km kommen solange aus der State-Datei (Fallback).", flush=True)

def load_state():
    try: return json.load(open(STATE))
    except Exception: return {}
def save_state(s):
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    json.dump(s, open(STATE, "w"))

# --- Minimaler PostgreSQL-Client, nur Stdlib (kein psycopg2 im Image noetig).
# Unterstuetzt Cleartext-, MD5- und SCRAM-SHA-256-Auth (Postgres-Default)
# plus Simple-Query. Nur fuer die eine km-Abfrage unten, kein ORM.
def _pg_recv(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("Postgres-Verbindung geschlossen")
        buf += chunk
    return buf

def _pg_msg(sock):
    typ = _pg_recv(sock, 1)
    (length,) = struct.unpack("!I", _pg_recv(sock, 4))
    return typ, _pg_recv(sock, length - 4)

def _pg_send(sock, typ, payload):
    sock.sendall(typ + struct.pack("!I", len(payload) + 4) + payload)

def _pg_query(host, port, user, password, dbname, sql, timeout=5):
    """Eine Simple-Query ausfuehren, Zeilen als Liste von Listen (str/None)."""
    with socket.create_connection((host, port), timeout=timeout) as sock:
        sock.settimeout(timeout)
        params = b"user\x00" + user.encode() + b"\x00database\x00" + dbname.encode() + b"\x00\x00"
        sock.sendall(struct.pack("!II", len(params) + 8, 196608) + params)
        client_nonce = base64.b64encode(os.urandom(18)).decode()
        client_first_bare = f"n=,r={client_nonce}"
        auth_msg = None
        while True:  # Auth-Phase bis ReadyForQuery
            typ, body = _pg_msg(sock)
            if typ == b"Z":
                break
            if typ == b"E":
                raise ConnectionError(_pg_error(body))
            if typ != b"R":
                continue  # S ParameterStatus, K BackendKeyData, N Notice
            (code,) = struct.unpack("!I", body[:4])
            if code == 0:
                continue
            elif code == 3:  # Cleartext
                _pg_send(sock, b"p", password.encode() + b"\x00")
            elif code == 5:  # MD5
                salt = body[4:8]
                stage1 = hashlib.md5((password + user).encode()).hexdigest()
                stage2 = "md5" + hashlib.md5(stage1.encode() + salt).hexdigest()
                _pg_send(sock, b"p", stage2.encode() + b"\x00")
            elif code == 10:  # SASL, Mechanismen in body[4:]
                if b"SCRAM-SHA-256\x00" not in body[4:]:
                    raise ConnectionError("Postgres bietet kein SCRAM-SHA-256 an")
                initial = ("n,," + client_first_bare).encode()
                _pg_send(sock, b"p", b"SCRAM-SHA-256\x00" + struct.pack("!I", len(initial)) + initial)
            elif code == 11:  # SASLContinue: Server-First
                parts = dict(p.split("=", 1) for p in body[4:].decode().split(","))
                server_nonce, salt_b64, iterations = parts["r"], parts["s"], int(parts["i"])
                if not server_nonce.startswith(client_nonce):
                    raise ConnectionError("SCRAM: Server-Nonce passt nicht")
                salted = hashlib.pbkdf2_hmac("sha256", password.encode(),
                                             base64.b64decode(salt_b64), iterations)
                client_key = hmac.new(salted, b"Client Key", hashlib.sha256).digest()
                stored_key = hashlib.sha256(client_key).digest()
                client_final_wo = f"c=biws,r={server_nonce}"
                auth_msg = f"{client_first_bare},{body[4:].decode()},{client_final_wo}"
                signature = hmac.new(stored_key, auth_msg.encode(), hashlib.sha256).digest()
                proof = bytes(a ^ b for a, b in zip(client_key, signature))
                final = f"{client_final_wo},p={base64.b64encode(proof).decode()}"
                _pg_send(sock, b"p", final.encode())
                # Server-Signatur fuer SASLFinal merken
                server_key = hmac.new(salted, b"Server Key", hashlib.sha256).digest()
                auth_msg = base64.b64encode(
                    hmac.new(server_key, auth_msg.encode(), hashlib.sha256).digest()).decode()
            elif code == 12:  # SASLFinal: Server-Signatur pruefen
                server_final = body[4:].decode()
                if auth_msg and server_final != f"v={auth_msg}":
                    raise ConnectionError("SCRAM: Server-Signatur ungueltig")
            else:
                raise ConnectionError(f"Postgres-Auth-Methode {code} nicht unterstuetzt")
        _pg_send(sock, b"Q", sql.encode() + b"\x00")
        rows, error = [], None
        while True:
            typ, body = _pg_msg(sock)
            if typ == b"D":  # DataRow
                (ncols,) = struct.unpack("!H", body[:2])
                pos, row = 2, []
                for _ in range(ncols):
                    (vlen,) = struct.unpack("!i", body[pos:pos + 4]); pos += 4
                    if vlen < 0:
                        row.append(None)
                    else:
                        row.append(body[pos:pos + vlen].decode()); pos += vlen
                rows.append(row)
            elif typ == b"E":
                error = _pg_error(body)
            elif typ == b"Z":
                break
        try:
            _pg_send(sock, b"X", b"")
        except OSError:
            pass
        if error:
            raise ConnectionError(error)
        return rows

def _pg_error(body):
    fields = {}
    for part in body.rstrip(b"\x00").split(b"\x00"):
        if len(part) > 1:
            fields[chr(part[0])] = part[1:].decode(errors="ignore")
    return fields.get("M", "Postgres-Fehler")

def _db_query(sql):
    if not os.environ.get("DATABASE_PASS"):
        _log_db_error("DATABASE_PASS nicht gesetzt")
        return None
    return _pg_query(
        os.environ.get("DATABASE_HOST", "database"),
        int(os.environ.get("DATABASE_PORT", "5432")),
        os.environ.get("DATABASE_USER", "teslamate"),
        os.environ["DATABASE_PASS"],
        os.environ.get("DATABASE_NAME", "teslamate"), sql)

_KM_SQL = """
              WITH bounds AS (
                SELECT date_trunc('day',   now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' AS d,
                       date_trunc('week',  now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' AS w,
                       date_trunc('month', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' AS m)
              SELECT
                (SELECT max(odometer) FROM positions, bounds WHERE car_id=%s AND date>=d)
              - coalesce((SELECT odometer FROM positions, bounds WHERE car_id=%s AND date<d AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
                         (SELECT min(odometer) FROM positions, bounds WHERE car_id=%s AND date>=d)),
                (SELECT max(odometer) FROM positions, bounds WHERE car_id=%s AND date>=w)
              - coalesce((SELECT odometer FROM positions, bounds WHERE car_id=%s AND date<w AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
                         (SELECT min(odometer) FROM positions, bounds WHERE car_id=%s AND date>=w)),
                (SELECT max(odometer) FROM positions, bounds WHERE car_id=%s AND date>=m)
              - coalesce((SELECT odometer FROM positions, bounds WHERE car_id=%s AND date<m AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
                         (SELECT min(odometer) FROM positions, bounds WHERE car_id=%s AND date>=m))
            """

def km_from_db(cid):
    """Legacy-Einzelabfrage (Tests/Kompatibilitaet)."""
    global _last_db_error_log
    try:
        cid = int(cid)
        rows = _db_query(_KM_SQL.replace("%s", str(cid)))
        if rows is None:
            return None
        row = rows[0] if rows else None
        if not row or all(v is None for v in row):
            return None
        _last_db_error_log = 0.0
        return [round(float(v), 1) if v is not None else None for v in row]
    except Exception as e:
        _log_db_error(e)
        return None

# Alle DB-Autos in EINER Abfrage: id/name/model aus cars, km aus
# positions.odometer UND als Gegenprobe Summe drives.distance,
# plus letzter Odometer-Stand. Grund (25.12.2026): Log zeigte
# [None, "Markus' Model X Plaid"], X-km 0 trotz Fahrten. Die alte
# Abfrage nahm MQTT-id blind als DB-car_id an; ist ein Auto in
# TeslaMate neu angelegt/umnummeriert, zeigen positions/drives auf
# eine andere car_id und die km bleiben 0. Darum wird unten ueber
# Name/Modell/Odometer gematcht, nicht nur ueber die id.
# Robust (25.12.2026, X-km live 0 trotz Fahrten, db_id korrekt, kein
# DB-Fehler): drives.distance kann NULL sein (dann end_km-start_km),
# eine Fahrt kann ueber Periodengrenze laufen (end_date zaehlt), und
# positions.odometer kann fehlen. Darum km = max(positions-Diff,
# drives-Summe, drives-Spanne max(end_km)-min(start_km)) plus
# Diagnose-Zaehler im Log (kein Standort), damit man live sieht, ob
# fuer ein Auto ueberhaupt positions/drives im Monat existieren.
_KM_ALL_SQL = """
WITH bounds AS (
  SELECT date_trunc('day',   now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' AS d,
         date_trunc('week',  now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' AS w,
         date_trunc('month', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' AS m)
SELECT c.id, c.name, c.model,
  (SELECT max(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=d)
  - coalesce((SELECT odometer FROM positions, bounds WHERE car_id=c.id AND date<d AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
             (SELECT min(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=d)),
  (SELECT max(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=w)
  - coalesce((SELECT odometer FROM positions, bounds WHERE car_id=c.id AND date<w AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
             (SELECT min(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=w)),
  (SELECT max(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=m)
  - coalesce((SELECT odometer FROM positions, bounds WHERE car_id=c.id AND date<m AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
             (SELECT min(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=m)),
  (SELECT coalesce(sum(coalesce(distance, end_km-start_km)),0) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=d),
  (SELECT coalesce(sum(coalesce(distance, end_km-start_km)),0) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=w),
  (SELECT coalesce(sum(coalesce(distance, end_km-start_km)),0) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=m),
  (SELECT odometer FROM positions WHERE car_id=c.id AND odometer IS NOT NULL ORDER BY date DESC LIMIT 1),
  (SELECT max(end_km)-min(start_km) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=d),
  (SELECT max(end_km)-min(start_km) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=w),
  (SELECT max(end_km)-min(start_km) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=m),
  (SELECT count(*) FROM positions, bounds WHERE car_id=c.id AND date>=m),
  (SELECT count(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=m),
  (SELECT min(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=m),
  (SELECT max(odometer) FROM positions, bounds WHERE car_id=c.id AND date>=m),
  (SELECT count(*) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=m),
  (SELECT count(distance) FROM drives, bounds WHERE car_id=c.id AND coalesce(end_date,start_date)>=m),
  (SELECT max(start_date) FROM drives WHERE car_id=c.id),
  (SELECT max(date) FROM positions WHERE car_id=c.id),
  (SELECT count(*) FROM drives WHERE car_id=c.id),
  (SELECT count(odometer) FROM positions WHERE car_id=c.id)
FROM cars c ORDER BY c.id
"""

def km_all_from_db():
    """Liste [{id,name,model,km:[t,w,m],odo,diag}] oder None bei DB-Fehler.
    km je Periode = max(positions-Diff, drives-Summe, drives-Spanne)."""
    global _last_db_error_log
    try:
        rows = _db_query(_KM_ALL_SQL)
        if rows is None:
            return None
        out = []
        for r in rows:
            def f(v):
                try: return float(v) if v is not None else None
                except (TypeError, ValueError): return None
            def i(v):
                try: return int(float(v)) if v is not None else None
                except (TypeError, ValueError): return None
            km = []
            for pos_km, drv_km, span_km in ((r[3], r[6], r[10]),
                                            (r[4], r[7], r[11]),
                                            (r[5], r[8], r[12])):
                vals = [v for v in (f(pos_km), f(drv_km), f(span_km))
                        if v is not None]
                km.append(round(max([0.0] + vals), 1) if vals else None)
            diag = {"pos_m": i(r[13]), "pos_odo_m": i(r[14]),
                    "odo_min_m": f(r[15]), "odo_max_m": f(r[16]),
                    "drv_m": i(r[17]), "drv_dist_m": i(r[18]),
                    "last_drv": (r[19] or "")[:16] or None,
                    "last_pos": (r[20] or "")[:16] or None,
                    "drv_all": i(r[21]), "pos_odo_all": i(r[22])}
            out.append({"id": r[0], "name": r[1], "model": r[2],
                        "km": km, "odo": f(r[9]), "diag": diag})
        _last_db_error_log = 0.0
        return out
    except Exception as e:
        _log_db_error(e)
        return None

def match_db_car(cid, car, db_cars):
    """MQTT-Auto -> DB-Auto. Reihenfolge: Name exakt, dann Modell +
    naechster Odometer, dann gleiche id (nur ohne Modell-Widerspruch),
    dann Odometer-Naehe (<100 km). None wenn nichts plausibel."""
    if not db_cars:
        return None
    name = str(car.get("display_name") or "").strip().lower()
    model = str(car.get("model") or "").strip().upper()
    try: odo = float(car["odometer"]) if car.get("odometer") else None
    except (TypeError, ValueError): odo = None
    if name:
        for d in db_cars:
            if str(d.get("name") or "").strip().lower() == name:
                return d
    def odo_diff(d):
        return abs(d["odo"] - odo) if (odo is not None and d.get("odo") is not None) else 1e18
    if model:
        same = [d for d in db_cars if str(d.get("model") or "").strip().upper() == model]
        if len(same) == 1:
            return same[0]
        if same:
            return min(same, key=odo_diff)
    for d in db_cars:
        if str(d.get("id")) == str(cid):
            dm = str(d.get("model") or "").strip().upper()
            if not model or not dm or dm == model:
                return d
    if odo is not None and db_cars:
        best = min(db_cars, key=odo_diff)
        if odo_diff(best) < 100:
            return best
    return None

def km_fallback(odo_hist, odo, today):
    """km Heute (seit Mitternacht), Woche (seit Montag), Monat (seit
    Monatserstem) aus den State-Tagesstaenden. Basis je Periode: letzter
    Stand VOR Periodenstart, sonst fruehester Stand IN der Periode
    (wie die DB-Query). So zeigt der Monat am Montag noch die Sonntags-km,
    waehrend Heute/Woche korrekt auf 0 zuruecksetzen."""
    entries = []
    for d, v in odo_hist.items():
        try:
            entries.append((date.fromisoformat(d), float(v)))
        except (TypeError, ValueError):
            continue
    entries.sort()
    starts = {
        "km_today": today,
        "km_week": today - timedelta(days=today.weekday()),  # Montag
        "km_month": today.replace(day=1),
    }
    out = {}
    for label, start in starts.items():
        before = [v for d, v in entries if d < start]
        if before:
            base = before[-1]
        else:
            inside = [v for d, v in entries if start <= d <= today]
            base = inside[0] if inside else odo
        out[label] = round(max(0.0, odo - base), 1)
    return out

def enrich(state, today=None):
    today = today or date.today()
    out = []
    db_cars = km_all_from_db()
    for cid, car in sorted(cars.items(), key=lambda kv: (len(kv[0]), kv[0])):
        c = {k: car[k] for k in FIELDS if k in car}
        odo = float(car["odometer"]) if car.get("odometer") else None
        if odo is not None:
            c["odometer"] = round(odo, 1)  # Total-km fuer Lambda-Anzeige
        hist = state.setdefault(cid, {"odo": {}, "over80_since": None})
        if odo is not None:
            hist["odo"][today.isoformat()] = odo
            c.update(km_fallback(hist["odo"], odo, today))
            # Tagesstaende aufraeumen: letzte 35 Tage behalten, plus den
            # letzten Stand vor Monatserstem als Monats-Basis.
            month_start = today.replace(day=1).isoformat()
            before_month = [d for d in hist["odo"] if d < month_start]
            keep_from = (today - timedelta(days=35)).isoformat()
            hist["odo"] = {d: v for d, v in hist["odo"].items()
                           if d >= keep_from
                           or (before_month and d == max(before_month))}
        matched = match_db_car(cid, car, db_cars)
        if matched:
            # DB gewinnt, aber nie unter den Odometer-Fallback fallen:
            # zeigt die DB 0, obwohl der Stand sich bewegt hat, zaehlt
            # der Fallback (z. B. positions ohne Odometer).
            for i, key in enumerate(("km_today", "km_week", "km_month")):
                db_v, fb_v = matched["km"][i], c.get(key)
                vals = [v for v in (db_v, fb_v) if v is not None]
                if vals:
                    c[key] = round(max(vals), 1)
        c["_log"] = {"mqtt_id": cid, "db_id": matched["id"] if matched else None,
                     "name": car.get("display_name"), "model": car.get("model"),
                     "odo": c.get("odometer"),
                     "km": [c.get("km_today"), c.get("km_week"), c.get("km_month")],
                     "diag": matched.get("diag") if matched else None}
        soc = float(car["battery_level"]) if car.get("battery_level") else None
        if soc is not None and soc > 80:
            hist["over80_since"] = hist["over80_since"] or time.time()
            c["over80_hours"] = round((time.time() - hist["over80_since"]) / 3600, 2)
        else:
            hist["over80_since"] = None
        model = str(car.get("model", "")).upper()
        c["consumption_kwh_100km"] = float(os.environ.get(
            f"CONSUMPTION_{model}", "21.4" if model == "X" else "16.8"))
        out.append(c)
    return out

def push(state):
    enriched = enrich(state)
    log_info = [c.pop("_log", {}) for c in enriched]  # nur Log, nicht senden
    payload = {"cars": enriched}  # kein SOLAR_KW mehr: Live-Banner via Solar-Lambda
    req = urllib.request.Request(os.environ["LAMBDA_URL"],
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json",
                 "x-tesla-secret": os.environ["PUSH_SECRET"]})
    with urllib.request.urlopen(req, timeout=20) as r:
        print("push ok", r.status, log_info, flush=True)
    save_state(state)

def on_message(_c, _u, msg):
    global dirty
    parts = msg.topic.split("/")  # teslamate/cars/<id>/<feld>
    if len(parts) == 4:
        cars.setdefault(parts[2], {})[parts[3]] = msg.payload.decode(errors="ignore")
        dirty = True

def main():
    import paho.mqtt.client as mqtt  # lazy: Modul bleibt ohne paho testbar
    for v in ("LAMBDA_URL", "PUSH_SECRET"):
        if not os.environ.get(v): sys.exit(f"Env {v} fehlt")
    state = load_state()
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_message = on_message
    client.connect(os.environ.get("MQTT_HOST", "mosquitto"),
                   int(os.environ.get("MQTT_PORT", "1883")), 60)
    client.subscribe("teslamate/cars/#")
    client.loop_start()
    interval = int(os.environ.get("PUSH_INTERVAL_SEC", "300"))
    time.sleep(10)  # retained MQTT-Werte einsammeln
    while True:
        global dirty
        if cars and dirty:
            try: push(state); dirty = False
            except Exception as e: print("push fehler:", e, flush=True)
        time.sleep(interval)

if __name__ == "__main__":
    main()
