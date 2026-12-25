#!/usr/bin/env python3
"""Tests fuer den Stdlib-Postgres-Client in push.py gegen Mock-Server.
Deckt SCRAM-SHA-256 (Postgres-Default), MD5 und Cleartext ab.
Lauf: python3 test_pg_client.py"""
import base64, hashlib, hmac, importlib.util, os, socket, struct, threading

spec = importlib.util.spec_from_file_location(
    "push", os.path.join(os.path.dirname(os.path.abspath(__file__)), "push.py"))
push = importlib.util.module_from_spec(spec)
spec.loader.exec_module(push)

USER, PW = "teslamate", "geheim-test"

def recv_n(c, n):
    buf = b""
    while len(buf) < n:
        chunk = c.recv(n - len(buf))
        assert chunk, "client closed"
        buf += chunk
    return buf

def msg(c):
    typ = recv_n(c, 1)
    (length,) = struct.unpack("!I", recv_n(c, 4))
    return typ, recv_n(c, length - 4)

def send(c, typ, payload):
    c.sendall(typ + struct.pack("!I", len(payload) + 4) + payload)

def serve(mode, result):
    srv = socket.socket()
    srv.bind(("127.0.0.1", 0)); srv.listen(1)
    port = srv.getsockname()[1]
    def run():
        c, _ = srv.accept()
        (length,) = struct.unpack("!I", recv_n(c, 4))
        startup = recv_n(c, length - 4)
        assert b"user\x00teslamate\x00" in startup and b"database\x00teslamate\x00" in startup
        if mode == "cleartext":
            send(c, b"R", struct.pack("!I", 3))
            typ, body = msg(c); assert typ == b"p" and body == PW.encode() + b"\x00"
        elif mode == "md5":
            salt = b"\x01\x02\x03\x04"
            send(c, b"R", struct.pack("!I", 5) + salt)
            typ, body = msg(c)
            stage1 = hashlib.md5((PW + USER).encode()).hexdigest()
            expect = "md5" + hashlib.md5(stage1.encode() + salt).hexdigest()
            assert body.decode().rstrip("\x00") == expect
        elif mode == "scram":
            send(c, b"R", struct.pack("!I", 10) + b"SCRAM-SHA-256\x00\x00")
            typ, body = msg(c)
            mech, rest = body.split(b"\x00", 1)
            assert mech == b"SCRAM-SHA-256"
            (ilen,) = struct.unpack("!I", rest[:4])
            client_first = rest[4:4 + ilen].decode()
            assert client_first.startswith("n,,n=,r=")
            client_first_bare = client_first[3:]
            client_nonce = client_first_bare.split("r=")[1]
            server_nonce = client_nonce + "ServerNonce123"
            salt = os.urandom(16); iterations = 4096
            server_first = f"r={server_nonce},s={base64.b64encode(salt).decode()},i={iterations}"
            send(c, b"R", struct.pack("!I", 11) + server_first.encode())
            typ, body = msg(c)
            client_final = body.decode()
            wo, proof_b64 = client_final.rsplit(",p=", 1)
            assert wo == f"c=biws,r={server_nonce}"
            salted = hashlib.pbkdf2_hmac("sha256", PW.encode(), salt, iterations)
            client_key = hmac.new(salted, b"Client Key", hashlib.sha256).digest()
            stored_key = hashlib.sha256(client_key).digest()
            auth_msg = f"{client_first_bare},{server_first},{wo}"
            signature = hmac.new(stored_key, auth_msg.encode(), hashlib.sha256).digest()
            recovered = bytes(a ^ b for a, b in zip(base64.b64decode(proof_b64), signature))
            assert recovered == client_key, "SCRAM proof wrong"
            server_key = hmac.new(salted, b"Server Key", hashlib.sha256).digest()
            server_sig = base64.b64encode(
                hmac.new(server_key, auth_msg.encode(), hashlib.sha256).digest()).decode()
            send(c, b"R", struct.pack("!I", 12) + f"v={server_sig}".encode())
        send(c, b"R", struct.pack("!I", 0))
        send(c, b"S", b"server_version\x0016.0\x00")
        send(c, b"K", struct.pack("!II", 123, 456))
        send(c, b"Z", b"I")
        typ, body = msg(c)
        assert typ == b"Q" and b"positions" in body and b"car_id=2" in body
        send(c, b"T", struct.pack("!H", 3))
        row = struct.pack("!H", 3)
        for v in (b"0", b"12.5", None):
            row += struct.pack("!i", -1 if v is None else len(v)) + (v or b"")
        send(c, b"D", row)
        send(c, b"C", b"SELECT 1\x00")
        send(c, b"Z", b"I")
        c.close(); srv.close()
        result.append("ok")
    threading.Thread(target=run, daemon=True).start()
    return port

for mode in ("scram", "md5", "cleartext"):
    result = []
    port = serve(mode, result)
    os.environ.update(DATABASE_HOST="127.0.0.1", DATABASE_PORT=str(port),
                      DATABASE_USER=USER, DATABASE_PASS=PW, DATABASE_NAME="teslamate")
    push._last_db_error_log = 0.0
    got = push.km_from_db("2")
    assert got == [0.0, 12.5, None], (mode, got)
    assert result == ["ok"], mode
    print(mode, "ok:", got)

print("alle PG-Client-Tests gruen: SCRAM-SHA-256, MD5, Cleartext")
