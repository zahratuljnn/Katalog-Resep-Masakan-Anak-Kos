import asyncio
import logging
import os
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal, Optional

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.cors import CORSMiddleware

from passwords import LoginThrottle, hash_password, verify_password
from supabase_db import DatabaseError, DuplicateError, Supabase

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

JWT_SECRET = os.environ.get("JWT_SECRET", "development-only-change-this-secret")
JWT_ALGORITHM = "HS256"
ACCESS_MINUTES = 60 * 24
REFRESH_DAYS = 30

# Database: Supabase (Postgres) lewat HTTPS. SUPABASE_URL & SUPABASE_SECRET_KEY dibaca dari backend/.env.
# Timeout pendek: kalau Supabase tidak terjangkau, gagal cepat (maks 10 detik), bukan menggantung.
db = Supabase()
security = HTTPBearer(auto_error=False)
logger = logging.getLogger(__name__)
login_throttle = LoginThrottle(max_failures=5, window_seconds=15 * 60)
DUMMY_HASH = hash_password("tidak-dipakai")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not db.configured:
        logger.warning("SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi di backend/.env; endpoint database akan menjawab 503.")
    yield
    await db.aclose()


app = FastAPI(title="Mealicious API", version="1.0.0", lifespan=lifespan)


@app.exception_handler(DatabaseError)
async def database_unavailable(_: Request, exc: DatabaseError) -> JSONResponse:
    logger.error("Database error: %s", exc.message)
    return JSONResponse(status_code=503, content={"detail": exc.message})

api_router = APIRouter(prefix="/api")


class Ingredient(BaseModel):
    name: str
    amount: str
    category: str = "Lainnya"


class Recipe(BaseModel):
    id: str
    title: str
    subtitle: str
    category: str
    collection: list[str]
    time_minutes: int
    price: int
    rating: float
    difficulty: Literal["Mudah", "Sedang"]
    accent: str
    ingredients: list[Ingredient]
    steps: list[str]
    tip: str


class PantryItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str = Field(min_length=1, max_length=60)
    quantity: str = Field(default="1 porsi", min_length=1, max_length=30)
    expires_at: str = Field(default="Tidak dicatat", max_length=30)
    category: str = Field(default="Lainnya", max_length=30)

    @field_validator("name", "quantity", "expires_at", "category")
    @classmethod
    def trim_text(cls, value: str) -> str:
        return value.strip()


class ShoppingItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str = Field(min_length=1, max_length=60)
    amount: str = Field(default="1", max_length=30)
    checked: bool = False


class ToggleFavorite(BaseModel):
    recipe_id: str


class AddShopping(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    amount: str = Field(default="1", max_length=30)

    @field_validator("name", "amount")
    @classmethod
    def trim_text(cls, value: str) -> str:
        return value.strip()


EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterInput(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Nama minimal 2 karakter")
        return value

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not EMAIL_PATTERN.match(value):
            raise ValueError("Format email belum benar")
        return value


class LoginInput(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return value.strip().lower()


class AuthSession(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user_id: str
    name: str
    email: str


class UserProfile(BaseModel):
    user_id: str
    name: str
    email: str


class RefreshInput(BaseModel):
    refresh_token: str


RECIPES: list[Recipe] = [
    Recipe(id="nasi-goreng-kos", title="Nasi Goreng Kos Spesial", subtitle="Sisa nasi jadi makan malam juara", category="Nasi", collection=["Satu Wajan", "3 Bahan", "Budget < Rp10 Rb"], time_minutes=12, price=9000, rating=4.9, difficulty="Mudah", accent="#A43716", ingredients=[Ingredient(name="Nasi putih", amount="1 piring", category="Pokok"), Ingredient(name="Telur", amount="1 butir", category="Protein"), Ingredient(name="Bawang putih", amount="1 siung", category="Bumbu"), Ingredient(name="Kecap manis", amount="1 sdm", category="Bumbu")], steps=["Panaskan sedikit minyak di wajan.", "Tumis bawang putih sampai harum, lalu masukkan telur dan orak-arik.", "Masukkan nasi dan kecap. Aduk sampai bumbu rata dan nasi sedikit kering.", "Cicipi, angkat, lalu sajikan hangat."], tip="Tambahkan irisan cabai kalau kamu suka rasa yang lebih nendang."),
    Recipe(id="mie-telur-kornet", title="Mie Telur Kornet", subtitle="Comfort food sat-set 10 menit", category="Mie", collection=["3 Bahan", "Camilan Malam"], time_minutes=10, price=11000, rating=4.8, difficulty="Mudah", accent="#D97706", ingredients=[Ingredient(name="Mie instan", amount="1 bungkus", category="Pokok"), Ingredient(name="Telur", amount="1 butir", category="Protein"), Ingredient(name="Kornet", amount="2 sdm", category="Protein")], steps=["Rebus mie sampai setengah matang, tiriskan.", "Tumis kornet sebentar lalu masukkan telur dan orak-arik.", "Masukkan mie dan bumbu, aduk sampai tercampur.", "Sajikan dengan daun bawang jika ada."], tip="Jangan terlalu lama merebus mie supaya teksturnya tetap kenyal."),
    Recipe(id="telur-geprek-sambal", title="Telur Geprek Sambal", subtitle="Pedas gurih, dompet tetap aman", category="Telur", collection=["Budget < Rp10 Rb", "Camilan Malam"], time_minutes=15, price=8000, rating=4.7, difficulty="Mudah", accent="#C53030", ingredients=[Ingredient(name="Telur", amount="2 butir", category="Protein"), Ingredient(name="Tepung serbaguna", amount="3 sdm", category="Pokok"), Ingredient(name="Cabai rawit", amount="5 buah", category="Bumbu"), Ingredient(name="Bawang putih", amount="1 siung", category="Bumbu")], steps=["Kocok telur, balur dengan tepung, lalu goreng hingga keemasan.", "Ulek cabai dan bawang putih dengan sedikit garam.", "Geprek telur di atas sambal sampai retak.", "Makan bersama nasi hangat."], tip="Goreng dengan api sedang agar bagian luar renyah tanpa cepat gosong."),
    Recipe(id="tumis-kangkung", title="Tumis Kangkung Bawang", subtitle="Sayur hijau cepat untuk satu orang", category="Sayur", collection=["Satu Wajan", "Budget < Rp10 Rb"], time_minutes=8, price=7000, rating=4.6, difficulty="Mudah", accent="#4E6B56", ingredients=[Ingredient(name="Kangkung", amount="1 ikat kecil", category="Sayur"), Ingredient(name="Bawang putih", amount="2 siung", category="Bumbu"), Ingredient(name="Saus tiram", amount="1 sdt", category="Bumbu")], steps=["Petik kangkung dan cuci bersih.", "Tumis bawang putih sampai wangi.", "Masukkan kangkung, saus tiram, dan sedikit air.", "Aduk cepat selama 2 menit lalu angkat."], tip="Masak singkat supaya warna kangkung tetap cantik dan teksturnya renyah."),
    Recipe(id="nasi-telur-kecap", title="Nasi Telur Kecap", subtitle="Menu tanggal tua yang selalu bisa diandalkan", category="Nasi", collection=["3 Bahan", "Budget < Rp10 Rb"], time_minutes=10, price=6500, rating=4.8, difficulty="Mudah", accent="#A43716", ingredients=[Ingredient(name="Nasi putih", amount="1 piring", category="Pokok"), Ingredient(name="Telur", amount="1 butir", category="Protein"), Ingredient(name="Kecap manis", amount="1 sdm", category="Bumbu")], steps=["Goreng telur mata sapi sesuai tingkat kematangan yang kamu suka.", "Campur kecap dengan sedikit air dan merica.", "Siram saus di atas telur dan nasi hangat.", "Santap selagi hangat."], tip="Beri sedikit minyak wijen untuk aroma ala kedai."),
    Recipe(id="ayam-kecap-mini", title="Ayam Kecap Mini", subtitle="Porsi pas, rasa tetap maksimal", category="Ayam", collection=["Satu Wajan"], time_minutes=25, price=18000, rating=4.8, difficulty="Sedang", accent="#8B4513", ingredients=[Ingredient(name="Dada ayam", amount="150 g", category="Protein"), Ingredient(name="Bawang bombai", amount="1/4 buah", category="Bumbu"), Ingredient(name="Kecap manis", amount="2 sdm", category="Bumbu"), Ingredient(name="Tomat", amount="1/2 buah", category="Sayur")], steps=["Potong ayam kecil-kecil agar cepat matang.", "Tumis bawang sampai layu lalu masukkan ayam.", "Tambahkan kecap, tomat, dan 100 ml air.", "Masak tertutup sampai saus mengental dan ayam matang."], tip="Potong ayam seragam supaya semua bagian matang bersamaan."),
    Recipe(id="sup-telur-tomat", title="Sup Telur Tomat", subtitle="Hangat, ringan, dan bikin nyaman", category="Sup", collection=["3 Bahan", "Budget < Rp10 Rb"], time_minutes=14, price=9000, rating=4.5, difficulty="Mudah", accent="#C53030", ingredients=[Ingredient(name="Telur", amount="1 butir", category="Protein"), Ingredient(name="Tomat", amount="1 buah", category="Sayur"), Ingredient(name="Daun bawang", amount="1 batang", category="Sayur")], steps=["Didihkan 350 ml air dan masukkan tomat iris.", "Kocok telur lalu tuang perlahan sambil diaduk.", "Bumbui garam, merica, dan kaldu.", "Taburi daun bawang dan sajikan."], tip="Tuang telur tipis-tipis untuk mendapatkan serat telur yang lembut."),
    Recipe(id="tuna-sambal-matah", title="Tuna Sambal Matah", subtitle="Naik kelas tanpa ribet", category="Lauk", collection=["3 Bahan"], time_minutes=12, price=19000, rating=4.7, difficulty="Mudah", accent="#4E6B56", ingredients=[Ingredient(name="Tuna kaleng", amount="1/2 kaleng", category="Protein"), Ingredient(name="Bawang merah", amount="3 butir", category="Bumbu"), Ingredient(name="Cabai rawit", amount="3 buah", category="Bumbu"), Ingredient(name="Jeruk limau", amount="1 buah", category="Bumbu")], steps=["Iris tipis bawang merah dan cabai.", "Campur dengan tuna, perasan jeruk, dan sedikit garam.", "Aduk rata dan diamkan 3 menit.", "Sajikan bersama nasi hangat."], tip="Siram sedikit minyak panas ke sambal agar aromanya makin keluar."),
    Recipe(id="roti-panggang-pisang", title="Roti Panggang Pisang", subtitle="Sarapan manis anti bosan", category="Sarapan", collection=["3 Bahan"], time_minutes=9, price=8000, rating=4.6, difficulty="Mudah", accent="#D97706", ingredients=[Ingredient(name="Roti tawar", amount="2 lembar", category="Pokok"), Ingredient(name="Pisang", amount="1 buah", category="Buah"), Ingredient(name="Margarin", amount="1 sdt", category="Pokok")], steps=["Oles roti dengan margarin.", "Letakkan irisan pisang di atas roti.", "Panggang di teflon sampai kedua sisi kecokelatan.", "Potong diagonal dan nikmati."], tip="Tabur kayu manis bila punya untuk aroma bakery."),
    Recipe(id="tahu-saus-tiram", title="Tahu Saus Tiram", subtitle="Gurih cepat untuk lauk darurat", category="Lauk", collection=["Satu Wajan", "Budget < Rp10 Rb"], time_minutes=13, price=7500, rating=4.5, difficulty="Mudah", accent="#4E6B56", ingredients=[Ingredient(name="Tahu putih", amount="3 buah", category="Protein"), Ingredient(name="Bawang putih", amount="1 siung", category="Bumbu"), Ingredient(name="Saus tiram", amount="1 sdm", category="Bumbu")], steps=["Potong tahu dan goreng sebentar sampai berkulit.", "Tumis bawang putih sampai harum.", "Masukkan tahu, saus tiram, dan 2 sdm air.", "Aduk hingga saus melapisi tahu."], tip="Tambahkan daun bawang di akhir agar tetap segar."),
    Recipe(id="makaroni-telur", title="Makaroni Telur", subtitle="Camilan malam yang bikin kenyang", category="Camilan", collection=["Camilan Malam", "Budget < Rp10 Rb"], time_minutes=18, price=9000, rating=4.4, difficulty="Mudah", accent="#A43716", ingredients=[Ingredient(name="Makaroni", amount="1 genggam", category="Pokok"), Ingredient(name="Telur", amount="1 butir", category="Protein"), Ingredient(name="Saus sambal", amount="1 sdm", category="Bumbu")], steps=["Rebus makaroni sampai lunak lalu tiriskan.", "Kocok telur dengan garam dan merica.", "Masak makaroni dan telur di wajan anti lengket.", "Sajikan dengan saus sambal."], tip="Masukkan sedikit air rebusan makaroni supaya lebih lembut."),
    Recipe(id="sarden-pedas", title="Sarden Pedas Kemangi", subtitle="Stok kaleng jadi lauk wangi", category="Lauk", collection=["Satu Wajan", "Budget < Rp10 Rb"], time_minutes=15, price=14000, rating=4.6, difficulty="Mudah", accent="#C53030", ingredients=[Ingredient(name="Sarden kaleng", amount="1 kaleng kecil", category="Protein"), Ingredient(name="Cabai merah", amount="2 buah", category="Bumbu"), Ingredient(name="Kemangi", amount="1 genggam", category="Sayur")], steps=["Tumis cabai sampai harum.", "Tuang sarden dan sedikit air.", "Masak hingga mendidih dan bumbu meresap.", "Matikan api lalu masukkan kemangi."], tip="Masukkan kemangi setelah api mati supaya wanginya tidak hilang."),
    Recipe(id="bubur-oat-gurih", title="Bubur Oat Gurih", subtitle="Hangat dan ringan untuk pagi sibuk", category="Sarapan", collection=["3 Bahan"], time_minutes=7, price=10000, rating=4.3, difficulty="Mudah", accent="#4E6B56", ingredients=[Ingredient(name="Oat", amount="5 sdm", category="Pokok"), Ingredient(name="Telur", amount="1 butir", category="Protein"), Ingredient(name="Daun bawang", amount="1 batang", category="Sayur")], steps=["Masak oat dengan 250 ml air sampai mengental.", "Masukkan telur sambil terus diaduk.", "Bumbui garam dan merica.", "Taburi daun bawang sebelum disantap."], tip="Tambahkan kecap asin sedikit untuk rasa gurih yang lebih dalam."),
    Recipe(id="capcay-kilat", title="Capcay Kilat", subtitle="Beresin sayur kulkas dalam satu wajan", category="Sayur", collection=["Satu Wajan"], time_minutes=16, price=13000, rating=4.5, difficulty="Mudah", accent="#4E6B56", ingredients=[Ingredient(name="Wortel", amount="1/2 buah", category="Sayur"), Ingredient(name="Kol", amount="1 genggam", category="Sayur"), Ingredient(name="Bakso", amount="3 buah", category="Protein"), Ingredient(name="Saus tiram", amount="1 sdt", category="Bumbu")], steps=["Tumis bawang dan wortel selama 2 menit.", "Masukkan bakso, kol, dan sedikit air.", "Tambahkan saus tiram dan merica.", "Masak sampai sayur matang tetapi masih renyah."], tip="Masukkan sayur sesuai tingkat kerasnya agar tidak ada yang lembek."),
    Recipe(id="pisang-cokelat-teflon", title="Pisang Cokelat Teflon", subtitle="Camilan manis dari bahan kos", category="Camilan", collection=["Camilan Malam", "Budget < Rp10 Rb"], time_minutes=11, price=8500, rating=4.6, difficulty="Mudah", accent="#8B4513", ingredients=[Ingredient(name="Pisang", amount="1 buah", category="Buah"), Ingredient(name="Roti tawar", amount="2 lembar", category="Pokok"), Ingredient(name="Meses", amount="1 sdm", category="Pokok")], steps=["Pipihkan roti dengan gelas.", "Isi pisang dan meses, gulung rapat.", "Panggang di teflon sampai kecokelatan.", "Potong dan sajikan hangat."], tip="Oles sedikit margarin di teflon supaya rotinya harum."),
    Recipe(id="tempe-oseng-kecap", title="Tempe Oseng Kecap", subtitle="Lauk hemat dengan tekstur nagih", category="Lauk", collection=["Satu Wajan", "Budget < Rp10 Rb"], time_minutes=17, price=8500, rating=4.7, difficulty="Mudah", accent="#A43716", ingredients=[Ingredient(name="Tempe", amount="1/2 papan", category="Protein"), Ingredient(name="Bawang merah", amount="2 butir", category="Bumbu"), Ingredient(name="Kecap manis", amount="1 sdm", category="Bumbu")], steps=["Potong tempe kecil dan goreng hingga kecokelatan.", "Tumis bawang sampai harum.", "Masukkan tempe, kecap, dan 2 sdm air.", "Aduk sampai bumbu meresap."], tip="Goreng tempe tidak terlalu kering supaya tetap juicy saat diberi saus."),
    Recipe(id="soto-mie-sederhana", title="Soto Mie Sederhana", subtitle="Kuah wangi buat hari mendung", category="Mie", collection=["Camilan Malam"], time_minutes=22, price=15000, rating=4.4, difficulty="Sedang", accent="#D97706", ingredients=[Ingredient(name="Mie telur", amount="1 porsi", category="Pokok"), Ingredient(name="Ayam suwir", amount="50 g", category="Protein"), Ingredient(name="Kol", amount="1 genggam", category="Sayur"), Ingredient(name="Bumbu soto", amount="1 sdt", category="Bumbu")], steps=["Tumis bumbu soto sampai wangi.", "Tambahkan 400 ml air dan masak sampai mendidih.", "Masukkan kol dan ayam suwir.", "Seduh mie terpisah, tuang kuah di atasnya."], tip="Peras jeruk nipis sebelum disantap untuk rasa segar."),
    Recipe(id="salad-tuna-jagung", title="Salad Tuna Jagung", subtitle="Segar kalau ingin makan ringan", category="Salad", collection=["3 Bahan"], time_minutes=10, price=16000, rating=4.2, difficulty="Mudah", accent="#4E6B56", ingredients=[Ingredient(name="Tuna kaleng", amount="1/2 kaleng", category="Protein"), Ingredient(name="Jagung manis", amount="3 sdm", category="Sayur"), Ingredient(name="Selada", amount="1 genggam", category="Sayur")], steps=["Cuci dan keringkan selada.", "Campur tuna dan jagung.", "Susun selada, tuna, dan jagung dalam mangkuk.", "Tambahkan mayones atau perasan jeruk sesuai selera."], tip="Simpan selada tetap kering agar tidak cepat layu."),
    Recipe(id="omelet-sayur", title="Omelet Sayur Kos", subtitle="Telur fluffy dengan isi kulkas", category="Telur", collection=["3 Bahan", "Budget < Rp10 Rb"], time_minutes=12, price=9500, rating=4.6, difficulty="Mudah", accent="#D97706", ingredients=[Ingredient(name="Telur", amount="2 butir", category="Protein"), Ingredient(name="Wortel", amount="1/4 buah", category="Sayur"), Ingredient(name="Daun bawang", amount="1 batang", category="Sayur")], steps=["Kocok telur bersama sayuran iris.", "Panaskan teflon dan tuang adonan.", "Lipat saat bagian bawah sudah set.", "Masak sebentar lalu pindahkan ke piring."], tip="Gunakan api kecil agar omelet matang merata dan tidak cepat kering."),
]

RECIPE_BY_ID = {recipe.id: recipe for recipe in RECIPES}

# --------------------------------------------------------------------------------------
# Push notification jarak jauh: backend -> layanan Expo Push -> FCM (Android) -> HP
# --------------------------------------------------------------------------------------
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
PUSH_CHANNEL_ID = "mealicious-reminders"  # sama dengan channel yang dibuat aplikasi (src/notifications.ts)
PUSH_TOKEN_PATTERN = re.compile(r"^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$")
# Tujuan yang boleh dibuka saat notifikasi diketuk; harus sama dengan ALLOWED_ROUTE di aplikasi.
PUSH_ROUTE_PATTERN = re.compile(r"^/(pantry|shopping|collections|recipe/[\w-]+|cook/[\w-]+|\(tabs\)(/[\w-]+)?)$")


def expo_http_client() -> httpx.AsyncClient:
    # Dibuat per permintaan (tidak dipakai ulang) supaya aman di hosting serverless yang mengganti event loop.
    return httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0))


async def push_delay(seconds: int) -> None:
    await asyncio.sleep(seconds)


async def send_push(user_id: str, title: str, body: str, route: str) -> None:
    """Kirim push otomatis ke semua perangkat milik user saat ada kejadian di aplikasi."""
    try:
        rows = await db.select_many("push_tokens", columns="token", user_id=user_id)
        tokens = [row["token"] for row in rows if row.get("token")]
        if not tokens:
            return
        messages = [
            {
                "to": token,
                "title": title,
                "body": body,
                "data": {"route": route},
                "channelId": PUSH_CHANNEL_ID,
                "sound": "default",
                "priority": "high",
            }
            for token in tokens
        ]
        async with expo_http_client() as client:
            response = await client.post(EXPO_PUSH_URL, json=messages, headers={"Accept": "application/json"})
        if response.status_code >= 400:
            logger.error("Expo Push menolak permintaan (%s): %s", response.status_code, response.text[:300])
            return
        tickets = response.json().get("data")
        if not isinstance(tickets, list):
            return
        for token, ticket in zip(tokens, tickets):
            if ticket.get("status") == "ok":
                continue
            reason = (ticket.get("details") or {}).get("error") or ticket.get("message") or "error"
            logger.warning("Push gagal untuk token %s: %s", token[:24], reason)
            if reason == "DeviceNotRegistered":
                await db.delete("push_tokens", token=token)
    except Exception as exc:  # notif gagal tidak boleh menggagalkan simpan belanja
        logger.error("Gagal kirim push: %s", exc)


def make_token(user_id: str, kind: str, expires: timedelta) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode({"sub": user_id, "kind": kind, "iat": now, "exp": now + expires}, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str, expected_kind: str) -> str:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token tidak valid atau sudah kedaluwarsa") from exc
    if payload.get("kind") != expected_kind or not payload.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token tidak sesuai")
    return str(payload["sub"])


def build_session(user: dict[str, Any], refresh_token: Optional[str] = None) -> AuthSession:
    user_id = user["user_id"]
    return AuthSession(
        access_token=make_token(user_id, "access", timedelta(minutes=ACCESS_MINUTES)),
        refresh_token=refresh_token or make_token(user_id, "refresh", timedelta(days=REFRESH_DAYS)),
        user_id=user_id,
        name=user["name"],
        email=user["email"],
    )


async def current_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> str:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token dibutuhkan")
    return decode_token(credentials.credentials, "access")


async def get_state(user_id: str) -> dict[str, Any]:
    doc = await db.select_one("user_states", user_id=user_id)
    if doc:
        return doc
    state = {"user_id": user_id, "favorites": [], "pantry": [], "shopping": [], "created_at": datetime.now(timezone.utc).isoformat()}
    created = await db.insert_ignore("user_states", state, on_conflict="user_id")
    if created:
        return created
    # Request lain sempat membuat barisnya lebih dulu; pakai yang sudah ada.
    return await db.select_one("user_states", user_id=user_id) or state


async def update_state(user_id: str, field: str, value: Any) -> None:
    await db.upsert("user_states", {"user_id": user_id, field: value}, on_conflict="user_id")


@app.get("/health", include_in_schema=False)
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/db", include_in_schema=False)
async def health_db() -> dict[str, str]:
    # Cek koneksi Supabase + kunci + tabel. Gagal => 503 dengan pesan yang menjelaskan penyebabnya.
    await db.ping()
    return {"status": "ok", "database": "supabase"}


@api_router.post("/auth/register", response_model=AuthSession, status_code=status.HTTP_201_CREATED)
async def register(input: RegisterInput) -> AuthSession:
    if await db.select_one("users", columns="user_id", email=input.email):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email sudah terdaftar. Coba masuk.")
    password_hash = await asyncio.to_thread(hash_password, input.password)
    user = {
        "user_id": f"usr_{uuid.uuid4().hex[:16]}",
        "name": input.name,
        "email": input.email,
        "password_hash": password_hash,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        await db.insert("users", dict(user))
    except DuplicateError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email sudah terdaftar. Coba masuk.") from exc
    await get_state(user["user_id"])
    return build_session(user)


@api_router.post("/auth/login", response_model=AuthSession)
async def login(input: LoginInput, request: Request) -> AuthSession:
    key = f"{input.email}|{request.client.host if request.client else '-'}"
    if login_throttle.blocked(key):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Terlalu banyak percobaan. Coba lagi dalam 15 menit.")
    user = await db.select_one("users", email=input.email)
    # Selalu hitung hash (pakai hash tiruan bila email tidak ada) supaya waktu respons tidak membocorkan email terdaftar.
    valid = await asyncio.to_thread(verify_password, input.password, user["password_hash"] if user else DUMMY_HASH)
    if not user or not valid:
        login_throttle.record_failure(key)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email atau kata sandi salah")
    login_throttle.clear(key)
    return build_session(user)


@api_router.post("/auth/refresh", response_model=AuthSession)
async def refresh_session(input: RefreshInput) -> AuthSession:
    user_id = decode_token(input.refresh_token, "refresh")
    user = await db.select_one("users", user_id=user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Akun tidak ditemukan")
    return build_session(user, refresh_token=input.refresh_token)


@api_router.get("/auth/me", response_model=UserProfile)
async def me(user_id: str = Depends(current_user)) -> UserProfile:
    user = await db.select_one("users", user_id=user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Akun tidak ditemukan")
    return UserProfile(user_id=user["user_id"], name=user["name"], email=user["email"])


@api_router.get("/recipes", response_model=list[Recipe])
async def list_recipes(q: Optional[str] = Query(default=None, max_length=60), category: Optional[str] = Query(default=None, max_length=30), max_price: Optional[int] = Query(default=None, ge=0, le=100000), max_time: Optional[int] = Query(default=None, ge=1, le=300), _: str = Depends(current_user)) -> list[Recipe]:
    recipes = RECIPES
    if q:
        search = q.lower().strip()
        recipes = [recipe for recipe in recipes if search in recipe.title.lower() or search in recipe.subtitle.lower() or any(search in item.name.lower() for item in recipe.ingredients)]
    if category and category != "Semua":
        recipes = [recipe for recipe in recipes if recipe.category == category]
    if max_price is not None:
        recipes = [recipe for recipe in recipes if recipe.price <= max_price]
    if max_time is not None:
        recipes = [recipe for recipe in recipes if recipe.time_minutes <= max_time]
    return recipes


@api_router.get("/recipes/random", response_model=Recipe)
async def random_recipe(_: str = Depends(current_user)) -> Recipe:
    # Deterministic enough for the API and avoids a second random dependency.
    index = int(datetime.now(timezone.utc).timestamp()) % len(RECIPES)
    return RECIPES[index]


@api_router.get("/recipes/{recipe_id}", response_model=Recipe)
async def get_recipe(recipe_id: str, _: str = Depends(current_user)) -> Recipe:
    recipe = RECIPE_BY_ID.get(recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Resep tidak ditemukan")
    return recipe


@api_router.get("/home")
async def home(user_id: str = Depends(current_user)) -> dict[str, Any]:
    state = await get_state(user_id)
    pantry_names = {item["name"].lower() for item in state.get("pantry", [])}
    quick = sorted(RECIPES, key=lambda recipe: recipe.time_minutes)[:4]
    picked = sorted(RECIPES, key=lambda recipe: (-recipe.rating, recipe.price))[:4]
    matches = []
    for recipe in RECIPES:
        available = sum(item.name.lower() in pantry_names for item in recipe.ingredients)
        matches.append((available / len(recipe.ingredients), recipe))
    matches.sort(key=lambda pair: pair[0], reverse=True)
    return {"pantry_count": len(state.get("pantry", [])), "favorite_count": len(state.get("favorites", [])), "quick_recipes": quick, "picked_recipes": picked, "best_match": matches[0][1] if matches else RECIPES[0], "tip": "Masak porsi secukupnya, simpan sisanya dengan rapi, dan jangan lupa minum air."}


@api_router.get("/me/state")
async def state(user_id: str = Depends(current_user)) -> dict[str, Any]:
    return await get_state(user_id)


@api_router.get("/favorites", response_model=list[Recipe])
async def favorites(user_id: str = Depends(current_user)) -> list[Recipe]:
    state = await get_state(user_id)
    return [RECIPE_BY_ID[recipe_id] for recipe_id in state.get("favorites", []) if recipe_id in RECIPE_BY_ID]


@api_router.post("/favorites/toggle")
async def toggle_favorite(input: ToggleFavorite, user_id: str = Depends(current_user)) -> dict[str, Any]:
    if input.recipe_id not in RECIPE_BY_ID:
        raise HTTPException(status_code=404, detail="Resep tidak ditemukan")
    state = await get_state(user_id)
    favorites_list = list(state.get("favorites", []))
    if input.recipe_id in favorites_list:
        favorites_list.remove(input.recipe_id)
        is_favorite = False
    else:
        favorites_list.append(input.recipe_id)
        is_favorite = True
    await update_state(user_id, "favorites", favorites_list)
    return {"is_favorite": is_favorite, "favorites": favorites_list}


@api_router.get("/pantry", response_model=list[PantryItem])
async def pantry(user_id: str = Depends(current_user)) -> list[PantryItem]:
    state = await get_state(user_id)
    return [PantryItem(**item) for item in state.get("pantry", [])]


@api_router.post("/pantry", response_model=PantryItem)
async def add_pantry(item: PantryItem, user_id: str = Depends(current_user)) -> PantryItem:
    state = await get_state(user_id)
    pantry_list = [existing for existing in state.get("pantry", []) if existing.get("name", "").lower() != item.name.lower()]
    pantry_list.append(item.model_dump())
    await update_state(user_id, "pantry", pantry_list)
    return item


@api_router.delete("/pantry/{item_id}")
async def delete_pantry(item_id: str, user_id: str = Depends(current_user)) -> dict[str, bool]:
    state = await get_state(user_id)
    pantry_list = [item for item in state.get("pantry", []) if item.get("id") != item_id]
    await update_state(user_id, "pantry", pantry_list)
    return {"deleted": True}


@api_router.get("/shopping", response_model=list[ShoppingItem])
async def shopping(user_id: str = Depends(current_user)) -> list[ShoppingItem]:
    state = await get_state(user_id)
    return [ShoppingItem(**item) for item in state.get("shopping", [])]


@api_router.post("/shopping", response_model=ShoppingItem)
async def add_shopping(input: AddShopping, user_id: str = Depends(current_user)) -> ShoppingItem:
    state = await get_state(user_id)
    item = ShoppingItem(name=input.name, amount=input.amount)
    shopping_list = list(state.get("shopping", []))
    shopping_list.append(item.model_dump())
    await update_state(user_id, "shopping", shopping_list)
    await send_push(user_id, "Daftar belanja diperbarui", f"{input.name} sudah ditambahkan.", "/shopping")
    return item


@api_router.patch("/shopping/{item_id}", response_model=ShoppingItem)
async def toggle_shopping(item_id: str, user_id: str = Depends(current_user)) -> ShoppingItem:
    state = await get_state(user_id)
    shopping_list = list(state.get("shopping", []))
    selected = next((item for item in shopping_list if item.get("id") == item_id), None)
    if not selected:
        raise HTTPException(status_code=404, detail="Item tidak ditemukan")
    selected["checked"] = not selected.get("checked", False)
    await update_state(user_id, "shopping", shopping_list)
    return ShoppingItem(**selected)


@api_router.delete("/shopping/{item_id}")
async def delete_shopping(item_id: str, user_id: str = Depends(current_user)) -> dict[str, bool]:
    state = await get_state(user_id)
    await update_state(user_id, "shopping", [item for item in state.get("shopping", []) if item.get("id") != item_id])
    return {"deleted": True}


@api_router.get("/stores/nearby")
async def nearby_stores(lat: float = Query(..., ge=-90, le=90), lng: float = Query(..., ge=-180, le=180), _: str = Depends(current_user)) -> list[dict[str, Any]]:
    # Store results stay useful in preview and can be replaced with a real provider later.
    return [{"id": "warung-ibu", "name": "Warung Ibu Sari", "distance": "0,4 km", "type": "Warung bahan harian", "lat": lat + 0.002, "lng": lng + 0.001}, {"id": "minimarket-ceria", "name": "Minimarket Ceria", "distance": "0,8 km", "type": "Minimarket 24 jam", "lat": lat - 0.004, "lng": lng + 0.003}, {"id": "pasar-pagi", "name": "Pasar Pagi Kos", "distance": "1,2 km", "type": "Pasar tradisional", "lat": lat + 0.006, "lng": lng - 0.002}]


class PushRegisterInput(BaseModel):
    token: str = Field(max_length=200)
    platform: Literal["android", "ios"] = "android"

    @field_validator("token")
    @classmethod
    def valid_token(cls, value: str) -> str:
        value = value.strip()
        if not PUSH_TOKEN_PATTERN.match(value):
            raise ValueError("Format token push belum benar")
        return value


class PushTestInput(BaseModel):
    title: str = Field(default="Mealicious dari server", max_length=80)
    body: str = Field(default="Ini push jarak jauh yang dikirim lewat backend.", max_length=200)
    route: str = "/(tabs)"
    delay_seconds: int = Field(default=0, ge=0, le=8)

    @field_validator("title", "body")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tidak boleh kosong")
        return value

    @field_validator("route")
    @classmethod
    def known_route(cls, value: str) -> str:
        if not PUSH_ROUTE_PATTERN.match(value):
            raise ValueError("Tujuan notifikasi tidak dikenal")
        return value


@api_router.post("/push/register")
async def register_push_token(input: PushRegisterInput, user_id: str = Depends(current_user)) -> dict[str, bool]:
    # Token yang sama di-upsert: kalau HP berpindah akun, token otomatis berpindah ke akun yang sedang masuk.
    await db.upsert(
        "push_tokens",
        {"token": input.token, "user_id": user_id, "platform": input.platform, "updated_at": datetime.now(timezone.utc).isoformat()},
        on_conflict="token",
    )
    return {"registered": True}


@api_router.post("/push/test")
async def send_test_push(input: PushTestInput, user_id: str = Depends(current_user)) -> dict[str, Any]:
    """Kirim push uji ke semua perangkat milik akun yang sedang masuk (lewat layanan Expo Push)."""
    tokens = [row["token"] for row in await db.select_many("push_tokens", columns="token", user_id=user_id)]
    if not tokens:
        raise HTTPException(status_code=404, detail="Belum ada perangkat terdaftar untuk akunmu. Buka aplikasi hasil build, izinkan notifikasi, lalu coba lagi.")
    if input.delay_seconds:
        await push_delay(input.delay_seconds)
    messages = [
        {"to": token, "title": input.title, "body": input.body, "data": {"route": input.route}, "channelId": PUSH_CHANNEL_ID, "sound": "default", "priority": "high"}
        for token in tokens
    ]
    try:
        async with expo_http_client() as client:
            response = await client.post(EXPO_PUSH_URL, json=messages, headers={"Accept": "application/json"})
    except httpx.HTTPError as exc:
        logger.error("Layanan push Expo tidak terjangkau (%s): %s", type(exc).__name__, exc)
        raise HTTPException(status_code=502, detail="Tidak bisa menghubungi layanan push Expo. Coba lagi sebentar.") from exc
    if response.status_code >= 400:
        logger.error("Layanan push Expo menolak permintaan: %s %s", response.status_code, response.text[:300])
        raise HTTPException(status_code=502, detail=f"Layanan push Expo menolak permintaan (kode {response.status_code}).")
    try:
        tickets = response.json().get("data")
    except (ValueError, AttributeError):
        tickets = None
    if not isinstance(tickets, list):
        raise HTTPException(status_code=502, detail="Respons layanan push Expo tidak dikenali.")
    accepted, errors = 0, []
    for token, ticket in zip(tokens, tickets):
        if ticket.get("status") == "ok":
            accepted += 1
            continue
        reason = (ticket.get("details") or {}).get("error") or ticket.get("message") or "error"
        errors.append(reason)
        if reason == "DeviceNotRegistered":  # aplikasi sudah dihapus / token kedaluwarsa
            await db.delete("push_tokens", token=token)
    return {"devices": len(tokens), "accepted": accepted, "errors": errors}


app.include_router(api_router)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
