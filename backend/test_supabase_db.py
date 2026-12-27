"""Tes backend terhadap Supabase PALSU (di memori), jadi tidak butuh internet atau akun Supabase.

Supabase palsu meniru perilaku PostgREST yang dipakai backend: filter `eq.`, `select`, `limit`,
upsert (`on_conflict` + `Prefer`), error 409/23505, 401, 404/PGRST205, 42501, dan aturan bahwa key
baru `sb_secret_...` TIDAK boleh dikirim di header Authorization.

Tes ke Supabase sungguhan: jalankan `python check_supabase.py`.
"""

import asyncio
import copy
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

import passwords
import server
from supabase_db import DatabaseError, DuplicateError, Supabase

SECRET = "sb_secret_testkey"
UNIQUE = {"users": ["user_id", "email"], "user_states": ["user_id"], "push_tokens": ["token"]}
DEFAULTS = {"user_states": lambda: {"favorites": [], "pantry": [], "shopping": []}}


class FakePostgrest:
    """Handler untuk httpx.MockTransport yang meniru PostgREST milik Supabase."""

    def __init__(self, key=SECRET, tables=("users", "user_states", "push_tokens")):
        self.key = key
        self.tables = {name: [] for name in tables}
        self.requests = []
        self.force_status = None  # (status, body) untuk memaksa error tertentu

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.force_status:
            status, body = self.force_status
            return httpx.Response(status, json=body)
        # Aturan platform Supabase: key baru bukan JWT, jadi tidak boleh ada di Authorization.
        if request.headers.get("apikey") != self.key:
            return httpx.Response(401, json={"message": "Invalid API key"})
        if self.key.startswith("sb_secret_") and "authorization" in request.headers:
            return httpx.Response(401, json={"message": "Invalid JWT"})

        table = request.url.path.rsplit("/", 1)[-1]
        if table not in self.tables:
            return httpx.Response(404, json={"code": "PGRST205", "message": f"Could not find the table 'public.{table}'"})
        rows = self.tables[table]
        params = dict(request.url.params)
        prefer = request.headers.get("prefer", "")

        if request.method == "GET":
            select, limit = params.pop("select", "*"), int(params.pop("limit", 10**9))
            matched = [r for r in rows if all(str(r.get(c)) == v[3:] for c, v in params.items() if v.startswith("eq."))]
            matched = matched[:limit]
            if select != "*":
                cols = select.split(",")
                matched = [{c: r[c] for c in cols} for r in matched]
            return httpx.Response(200, json=copy.deepcopy(matched))

        if request.method == "POST":
            row = json.loads(request.content)
            on_conflict = params.get("on_conflict")
            existing = None
            if on_conflict:
                existing = next((r for r in rows if r[on_conflict] == row[on_conflict]), None)
            if existing is not None:
                if "ignore-duplicates" in prefer:
                    return httpx.Response(200, json=[])
                existing.update(row)  # merge-duplicates: hanya kolom di payload yang berubah
                return httpx.Response(200, json=[copy.deepcopy(existing)])
            for col in UNIQUE[table]:
                if any(r[col] == row.get(col) for r in rows):
                    return httpx.Response(409, json={"code": "23505", "message": f"duplicate key value violates unique constraint on {col}"})
            full = {**DEFAULTS.get(table, lambda: {})(), "created_at": datetime.now(timezone.utc).isoformat(), **row}
            rows.append(full)
            return httpx.Response(201, json=[copy.deepcopy(full)])

        if request.method == "DELETE":
            rows[:] = [r for r in rows if not all(str(r.get(c)) == v[3:] for c, v in params.items() if v.startswith("eq."))]
            return httpx.Response(204)

        return httpx.Response(405, json={"message": "method not allowed"})


def make_db(fake: FakePostgrest, key=SECRET) -> Supabase:
    return Supabase("https://abcd.supabase.co", key, transport=httpx.MockTransport(fake))


@pytest.fixture
def fake():
    return FakePostgrest()


@pytest.fixture
def client(fake, monkeypatch):
    monkeypatch.setattr(server, "db", make_db(fake))
    # Hash cepat khusus tes (verifikasi tetap membaca jumlah putaran dari hash yang tersimpan).
    monkeypatch.setattr(server, "hash_password", lambda pw: passwords.hash_password(pw, rounds=1000))
    server.login_throttle._failures.clear()
    with TestClient(server.app) as test_client:
        yield test_client


def register(client, email="rani@example.com", name="Rani", password="rahasia123"):
    return client.post("/api/auth/register", json={"name": name, "email": email, "password": password})


def auth(session):
    return {"Authorization": f"Bearer {session['access_token']}"}


# ---------------------------------------------------------------- akun & sesi
def test_register_login_refresh_me(client, fake):
    response = register(client, email="  Rani@Example.COM ")
    assert response.status_code == 201
    session = response.json()
    assert session["email"] == "rani@example.com"
    assert session["user_id"].startswith("usr_")

    # Yang tersimpan di database: email huruf kecil + hash, bukan kata sandi polos.
    stored = fake.tables["users"][0]
    assert stored["email"] == "rani@example.com"
    assert "rahasia123" not in json.dumps(stored)
    assert stored["password_hash"].startswith("pbkdf2_sha256$")

    login = client.post("/api/auth/login", json={"email": "RANI@example.com", "password": "rahasia123"})
    assert login.status_code == 200
    assert login.json()["user_id"] == session["user_id"]

    refreshed = client.post("/api/auth/refresh", json={"refresh_token": session["refresh_token"]})
    assert refreshed.status_code == 200
    assert refreshed.json()["refresh_token"] == session["refresh_token"]

    me = client.get("/api/auth/me", headers=auth(session))
    assert me.status_code == 200
    assert me.json() == {"user_id": session["user_id"], "name": "Rani", "email": "rani@example.com"}


def test_register_email_dengan_plus_dan_karakter_khusus(client):
    # '+' pada email harus ter-encode benar di query filter, kalau tidak login/cek duplikat salah.
    assert register(client, email="rani+kos@example.com").status_code == 201
    assert register(client, email="rani+kos@example.com").status_code == 409
    login = client.post("/api/auth/login", json={"email": "rani+kos@example.com", "password": "rahasia123"})
    assert login.status_code == 200


def test_email_duplikat_ditolak_409(client):
    assert register(client).status_code == 201
    duplicate = register(client)
    assert duplicate.status_code == 409
    assert "sudah terdaftar" in duplicate.json()["detail"]


def test_login_salah_dan_pembatas(client):
    register(client)
    wrong_pw = client.post("/api/auth/login", json={"email": "rani@example.com", "password": "salah"})
    unknown = client.post("/api/auth/login", json={"email": "tidakada@example.com", "password": "salah"})
    assert wrong_pw.status_code == unknown.status_code == 401
    assert wrong_pw.json()["detail"] == unknown.json()["detail"]  # tidak membocorkan email terdaftar
    for _ in range(4):
        client.post("/api/auth/login", json={"email": "rani@example.com", "password": "salah"})
    assert client.post("/api/auth/login", json={"email": "rani@example.com", "password": "salah"}).status_code == 429


def test_endpoint_butuh_token(client):
    assert client.get("/api/recipes").status_code == 401
    assert client.get("/api/home").status_code == 401


def test_register_race_duplicate_dari_database(client, fake):
    """Dua request register bersamaan: cek-awal lolos, INSERT kedua kena unique constraint -> tetap 409."""
    session = register(client).json()
    original = server.db.select_one
    calls = {"n": 0}

    async def blind_select(table, **kwargs):  # pura-pura belum ada saat cek awal
        calls["n"] += 1
        return None if calls["n"] == 1 else await original(table, **kwargs)

    server.db.select_one = blind_select
    response = register(client)
    assert response.status_code == 409
    assert len(fake.tables["users"]) == 1 and session["user_id"] == fake.tables["users"][0]["user_id"]


# ------------------------------------------------------- state: favorit/pantry/belanja
def test_alur_state_pengguna(client, fake):
    session = register(client).json()
    headers = auth(session)

    home = client.get("/api/home", headers=headers).json()
    assert home["pantry_count"] == 0 and home["favorite_count"] == 0
    assert len(fake.tables["user_states"]) == 1  # state dibuat sekali, bukan tiap request
    client.get("/api/home", headers=headers)
    assert len(fake.tables["user_states"]) == 1

    # favorit
    toggled = client.post("/api/favorites/toggle", json={"recipe_id": "nasi-goreng-kos"}, headers=headers).json()
    assert toggled == {"is_favorite": True, "favorites": ["nasi-goreng-kos"]}
    assert [r["id"] for r in client.get("/api/favorites", headers=headers).json()] == ["nasi-goreng-kos"]
    assert client.post("/api/favorites/toggle", json={"recipe_id": "nasi-goreng-kos"}, headers=headers).json()["is_favorite"] is False
    assert client.post("/api/favorites/toggle", json={"recipe_id": "tidak-ada"}, headers=headers).status_code == 404

    # pantry: nama sama (beda huruf besar/kecil) menggantikan yang lama; hapus per id
    first = client.post("/api/pantry", json={"name": "Telur", "quantity": "6 butir"}, headers=headers).json()
    second = client.post("/api/pantry", json={"name": "telur", "quantity": "10 butir"}, headers=headers).json()
    items = client.get("/api/pantry", headers=headers).json()
    assert len(items) == 1 and items[0]["id"] == second["id"] and items[0]["quantity"] == "10 butir"
    assert client.delete(f"/api/pantry/{first['id']}", headers=headers).json() == {"deleted": True}
    assert len(client.get("/api/pantry", headers=headers).json()) == 1
    assert client.delete(f"/api/pantry/{second['id']}", headers=headers).json() == {"deleted": True}
    assert client.get("/api/pantry", headers=headers).json() == []

    # belanja: tambah, centang (toggle), hapus
    item = client.post("/api/shopping", json={"name": " Kecap ", "amount": "1 botol"}, headers=headers).json()
    assert item["name"] == "Kecap" and item["checked"] is False
    assert client.patch(f"/api/shopping/{item['id']}", headers=headers).json()["checked"] is True
    assert client.patch(f"/api/shopping/{item['id']}", headers=headers).json()["checked"] is False
    assert client.patch("/api/shopping/nope", headers=headers).status_code == 404
    client.delete(f"/api/shopping/{item['id']}", headers=headers)
    assert client.get("/api/shopping", headers=headers).json() == []

    state = client.get("/api/me/state", headers=headers).json()
    assert state["user_id"] == session["user_id"] and state["shopping"] == []


def test_state_pengguna_terpisah(client):
    a, b = register(client, email="a@example.com").json(), register(client, email="b@example.com").json()
    client.post("/api/pantry", json={"name": "Tahu"}, headers=auth(a))
    assert len(client.get("/api/pantry", headers=auth(a)).json()) == 1
    assert client.get("/api/pantry", headers=auth(b)).json() == []


def test_get_state_race_baris_sudah_dibuat_request_lain(client, fake):
    """insert_ignore mengembalikan None (barisnya keburu dibuat request lain) -> pakai baris yang ada."""
    session = register(client).json()
    fake.tables["user_states"][0]["favorites"] = ["x"]  # baris yang dibuat saat register
    real_select = server.db.select_one
    first = {"done": False}

    async def select_once_empty(table, **kwargs):
        if table == "user_states" and not first["done"]:
            first["done"] = True
            return None
        return await real_select(table, **kwargs)

    server.db.select_one = select_once_empty
    state = asyncio.run(server.get_state(session["user_id"]))
    assert state["favorites"] == ["x"]
    assert len(fake.tables["user_states"]) == 1


def test_resep_dan_data_statis_tidak_berubah(client):
    session = register(client).json()
    recipes = client.get("/api/recipes", headers=auth(session)).json()
    assert len(recipes) == 19  # sama dengan jumlah resep di server.py versi MongoDB
    assert [r["id"] for r in client.get("/api/recipes?category=Nasi", headers=auth(session)).json()] == ["nasi-goreng-kos", "nasi-telur-kecap"]
    assert client.get("/api/recipes/tumis-kangkung", headers=auth(session)).json()["title"] == "Tumis Kangkung Bawang"
    assert client.get("/api/stores/nearby?lat=-7.9&lng=112.6", headers=auth(session)).status_code == 200


# --------------------------------------------------------------- penanganan error
def test_health_dan_health_db(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/health/db").json() == {"status": "ok", "database": "supabase"}


def test_belum_dikonfigurasi_503_jelas(monkeypatch):
    monkeypatch.setattr(server, "db", Supabase("", ""))
    with TestClient(server.app) as test_client:
        assert test_client.get("/health").status_code == 200  # server tetap hidup
        response = test_client.post("/api/auth/login", json={"email": "a@b.co", "password": "x"})
        assert response.status_code == 503
        assert "SUPABASE_URL" in response.json()["detail"]


def test_url_diisi_dengan_akhiran_rest_v1_tetap_benar():
    assert Supabase("https://abcd.supabase.co/rest/v1/", "k").url == "https://abcd.supabase.co"
    assert not Supabase("postgresql://user:pw@host:5432/postgres", "k").configured  # salah tempel connection string


@pytest.mark.parametrize(
    "status, body, expected",
    [
        (401, {"message": "Invalid API key"}, "SUPABASE_SECRET_KEY"),
        (403, {"code": "42501", "message": "permission denied for table users"}, "GRANT"),
        (404, {"code": "PGRST205", "message": "Could not find the table"}, "supabase_schema.sql"),
        (500, {"message": "boom"}, "Supabase error 500"),
    ],
)
def test_error_supabase_jadi_503_dengan_petunjuk(client, fake, status, body, expected):
    fake.force_status = (status, body)
    response = client.post("/api/auth/login", json={"email": "a@b.co", "password": "x"})
    assert response.status_code == 503
    assert expected in response.json()["detail"]


def test_supabase_tidak_terjangkau_503(monkeypatch):
    def offline(request):
        raise httpx.ConnectError("jaringan mati")

    monkeypatch.setattr(server, "db", Supabase("https://abcd.supabase.co", SECRET, transport=httpx.MockTransport(offline)))
    with TestClient(server.app) as test_client:
        response = test_client.post("/api/auth/login", json={"email": "a@b.co", "password": "x"})
        assert response.status_code == 503
        assert "Tidak bisa terhubung ke Supabase" in response.json()["detail"]


def test_tabel_belum_dibuat(monkeypatch):
    broken = FakePostgrest(tables=())
    monkeypatch.setattr(server, "db", make_db(broken))
    with TestClient(server.app) as test_client:
        response = test_client.get("/health/db")
        assert response.status_code == 503 and "supabase_schema.sql" in response.json()["detail"]


# ---------------------------------------------------------- header autentikasi key
def test_key_baru_hanya_lewat_apikey_dan_key_lama_juga_authorization():
    new_key = Supabase("https://abcd.supabase.co", "sb_secret_abc")
    assert new_key._headers["apikey"] == "sb_secret_abc"
    assert "Authorization" not in new_key._headers

    legacy = Supabase("https://abcd.supabase.co", "eyJhbGciOi.payload.sig")
    assert legacy._headers["Authorization"] == "Bearer eyJhbGciOi.payload.sig"
    assert legacy._headers["apikey"] == "eyJhbGciOi.payload.sig"


def test_key_baru_diterima_platform_palsu(fake):
    # FakePostgrest menolak request yang mengirim sb_secret_ di Authorization (meniru "Invalid JWT").
    asyncio.run(make_db(fake).ping())
    assert all("authorization" not in r.headers for r in fake.requests)


def test_client_langsung_insert_dan_duplikat(fake):
    db = make_db(fake)
    row = {"user_id": "u1", "name": "A", "email": "a@x.co", "password_hash": "h"}
    assert asyncio.run(db.insert("users", row))["user_id"] == "u1"
    with pytest.raises(DuplicateError):
        asyncio.run(db.insert("users", dict(row, user_id="u2")))  # email sama
    with pytest.raises(DatabaseError):
        asyncio.run(Supabase("https://abcd.supabase.co", "salah", transport=httpx.MockTransport(fake)).ping())


def test_klien_tetap_jalan_saat_event_loop_berganti():
    """Regresi: di hosting serverless event loop bisa berganti antar permintaan.
    Klien yang dipakai ulang lintas loop dulu gagal dengan "RuntimeError: Event loop is closed"."""

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"  # koneksi persisten (keep-alive), seperti Supabase sungguhan

        def do_GET(self):
            body = b"[]"
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        db = Supabase(f"http://127.0.0.1:{httpd.server_address[1]}", SECRET)  # transport sungguhan, bukan palsu
        for _ in range(4):
            asyncio.run(db.ping())  # tiap asyncio.run = event loop baru
        asyncio.run(db.aclose())
    finally:
        httpd.shutdown()


# ------------------------------------------------------------ push jarak jauh
TOKEN = "ExponentPushToken[abcdefghijklmnopqrstuv]"
TOKEN_2 = "ExponentPushToken[zyxwvutsrqponmlkjihgfe]"


class FakeExpo:
    """Meniru layanan Expo Push (https://exp.host/--/api/v2/push/send)."""

    def __init__(self):
        self.requests = []
        self.mode = "ok"

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.mode == "down":
            raise httpx.ConnectError("jaringan mati")
        if self.mode == "http500":
            return httpx.Response(500, json={"errors": [{"message": "boom"}]})
        if self.mode == "garbage":
            return httpx.Response(200, json={"errors": [{"message": "payload salah"}]})
        messages = json.loads(request.content)
        if self.mode == "not_registered":
            tickets = [{"status": "error", "message": "device gone", "details": {"error": "DeviceNotRegistered"}} for _ in messages]
        else:
            tickets = [{"status": "ok", "id": f"tiket-{i}"} for i, _ in enumerate(messages)]
        return httpx.Response(200, json={"data": tickets})

    def messages(self):
        return json.loads(self.requests[0].content)


@pytest.fixture
def expo(monkeypatch):
    fake_expo = FakeExpo()
    monkeypatch.setattr(server, "expo_http_client", lambda: httpx.AsyncClient(transport=httpx.MockTransport(fake_expo)))
    return fake_expo


def register_token(client, session, token=TOKEN, **extra):
    return client.post("/api/push/register", json={"token": token, **extra}, headers=auth(session))


def test_push_register_menyimpan_token_dan_token_pindah_akun(client, fake):
    a = register(client, email="a@example.com").json()
    b = register(client, email="b@example.com").json()
    response = register_token(client, a, platform="android")
    assert response.status_code == 200 and response.json() == {"registered": True}
    assert [(r["token"], r["user_id"], r["platform"]) for r in fake.tables["push_tokens"]] == [(TOKEN, a["user_id"], "android")]

    register_token(client, a)  # daftar ulang token yang sama: tidak dobel
    assert len(fake.tables["push_tokens"]) == 1

    register_token(client, b)  # HP yang sama dipakai akun lain: token ikut pindah
    assert [(r["token"], r["user_id"]) for r in fake.tables["push_tokens"]] == [(TOKEN, b["user_id"])]


def test_push_register_validasi_dan_wajib_login(client):
    session = register(client).json()
    for bad in ["", "abc", "ExponentPushToken[]", "ExponentPushToken[pendek]", "ExponentPushToken[abc def ghijklmnop]", "x" + TOKEN, TOKEN + "x"]:
        assert register_token(client, session, token=bad).status_code == 422, bad
    assert register_token(client, session, platform="windows").status_code == 422
    assert register_token(client, session, token="ExpoPushToken[abcdefghijklmnopqrstuv]").status_code == 200  # format lama tetap diterima
    assert client.post("/api/push/register", json={"token": TOKEN}).status_code == 401


def test_push_test_mengirim_ke_layanan_expo(client, expo):
    session = register(client).json()
    register_token(client, session)
    response = client.post("/api/push/test", json={"route": "/shopping"}, headers=auth(session))
    assert response.status_code == 200
    assert response.json() == {"devices": 1, "accepted": 1, "errors": []}
    assert str(expo.requests[0].url) == "https://exp.host/--/api/v2/push/send"
    assert expo.messages() == [{
        "to": TOKEN,
        "title": server.PushTestInput().title,
        "body": server.PushTestInput().body,
        "data": {"route": "/shopping"},
        "channelId": "mealicious-reminders",
        "sound": "default",
        "priority": "high",
    }]


def test_push_test_tanpa_perangkat_terdaftar_404(client, expo):
    session = register(client).json()
    response = client.post("/api/push/test", json={}, headers=auth(session))
    assert response.status_code == 404 and "Belum ada perangkat" in response.json()["detail"]
    assert expo.requests == []  # tidak ada yang dikirim ke Expo


def test_push_test_hanya_ke_perangkat_milik_sendiri(client, expo):
    a = register(client, email="a@example.com").json()
    b = register(client, email="b@example.com").json()
    register_token(client, a, token=TOKEN)
    register_token(client, b, token=TOKEN_2)
    assert client.post("/api/push/test", json={}, headers=auth(a)).json()["devices"] == 1
    assert [m["to"] for m in expo.messages()] == [TOKEN]  # token milik akun lain tidak ikut dikirimi


def test_push_test_banyak_perangkat_satu_akun(client, expo):
    session = register(client).json()
    register_token(client, session, token=TOKEN)
    register_token(client, session, token=TOKEN_2)
    response = client.post("/api/push/test", json={}, headers=auth(session)).json()
    assert response == {"devices": 2, "accepted": 2, "errors": []}
    assert sorted(m["to"] for m in expo.messages()) == sorted([TOKEN, TOKEN_2])


@pytest.mark.parametrize(
    "payload",
    [{"route": "/admin"}, {"route": "https://jahat.example"}, {"route": "/recipe/../x"}, {"delay_seconds": 9}, {"delay_seconds": -1}, {"title": "   "}, {"body": ""}, {"title": "x" * 81}],
)
def test_push_test_validasi_input(client, expo, payload):
    session = register(client).json()
    register_token(client, session)
    assert client.post("/api/push/test", json=payload, headers=auth(session)).status_code == 422
    assert expo.requests == []


def test_push_test_jeda_dan_wajib_login(client, expo, monkeypatch):
    waits = []

    async def fake_delay(seconds):
        waits.append(seconds)

    monkeypatch.setattr(server, "push_delay", fake_delay)
    session = register(client).json()
    register_token(client, session)
    assert client.post("/api/push/test", json={"delay_seconds": 5}, headers=auth(session)).status_code == 200
    assert waits == [5]
    assert client.post("/api/push/test", json={}).status_code == 401


def test_push_test_token_mati_dihapus_dari_database(client, fake, expo):
    session = register(client).json()
    register_token(client, session)
    expo.mode = "not_registered"
    response = client.post("/api/push/test", json={}, headers=auth(session)).json()
    assert response == {"devices": 1, "accepted": 0, "errors": ["DeviceNotRegistered"]}
    assert fake.tables["push_tokens"] == []


@pytest.mark.parametrize("mode", ["down", "http500", "garbage"])
def test_push_test_layanan_expo_bermasalah_502(client, fake, expo, mode):
    session = register(client).json()
    register_token(client, session)
    expo.mode = mode
    response = client.post("/api/push/test", json={}, headers=auth(session))
    assert response.status_code == 502
    assert len(fake.tables["push_tokens"]) == 1  # token tidak dihapus hanya karena Expo sedang bermasalah


def test_delete_wajib_ada_filter(fake):
    with pytest.raises(ValueError):
        asyncio.run(make_db(fake).delete("push_tokens"))
