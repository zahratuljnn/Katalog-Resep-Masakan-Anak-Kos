"""Klien Supabase tipis (PostgREST lewat HTTPS) pengganti Motor/MongoDB.

Kenapa HTTPS/REST, bukan koneksi Postgres langsung?
- Jalan di port 443, jadi lolos di hampir semua jaringan (kampus, kos, hotspot HP).
- Koneksi Postgres langsung di paket gratis Supabase memakai IPv6, yang sering tidak
  tersedia di jaringan rumah; lewat REST masalah itu tidak ada.

Gunakan SECRET key (sb_secret_...) atau service_role key lama (eyJ...). Key ini HANYA
boleh ada di backend/.env, jangan pernah di frontend.
"""

from __future__ import annotations

import asyncio
import logging
import os
from typing import Any, Optional

import httpx

logger = logging.getLogger(__name__)


class DatabaseError(Exception):
    """Database tidak bisa dipakai. `message` aman ditampilkan ke pengguna aplikasi."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class DuplicateError(DatabaseError):
    """Pelanggaran unique constraint (misalnya email sudah terdaftar)."""


def _normalize_url(url: str) -> str:
    url = (url or "").strip().rstrip("/")
    if url.endswith("/rest/v1"):
        url = url[: -len("/rest/v1")]
    return url


class Supabase:
    def __init__(
        self,
        url: Optional[str] = None,
        key: Optional[str] = None,
        *,
        timeout: float = 10.0,
        transport: Optional[httpx.AsyncBaseTransport] = None,
    ):
        self.url = _normalize_url(url if url is not None else os.environ.get("SUPABASE_URL", ""))
        self.key = (
            key
            if key is not None
            else os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
        ).strip()
        self.configured = self.url.startswith(("http://", "https://")) and bool(self.key)

        # Key baru (sb_secret_...) bukan JWT: hanya boleh lewat header `apikey`.
        # Key lama (service_role, diawali "eyJ") adalah JWT dan lazim dikirim di keduanya.
        headers = {"apikey": self.key, "Content-Type": "application/json"}
        if self.key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {self.key}"

        self._headers = headers
        self._base_url = f"{self.url}/rest/v1" if self.configured else "http://supabase.invalid/rest/v1"
        self._timeout = httpx.Timeout(timeout, connect=5.0)
        self._transport = transport
        self._client: Optional[httpx.AsyncClient] = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def _get_client(self) -> httpx.AsyncClient:
        # Klien httpx terikat ke event loop tempat ia dipertama kali dipakai. Di hosting serverless (mis. Vercel)
        # event loop bisa berganti antar permintaan, dan memakai klien lama memunculkan
        # "RuntimeError: Event loop is closed". Jadi klien dibuat ulang bila loop-nya berbeda.
        loop = asyncio.get_running_loop()
        if self._client is None or self._loop is not loop:
            self._client = httpx.AsyncClient(
                base_url=self._base_url,
                headers=self._headers,
                timeout=self._timeout,
                transport=self._transport,
            )
            self._loop = loop
        return self._client

    async def aclose(self) -> None:
        if self._client is not None and self._loop is asyncio.get_running_loop():
            await self._client.aclose()
        self._client = None
        self._loop = None

    # ------------------------------------------------------------------ inti
    async def _request(
        self,
        method: str,
        table: str,
        *,
        params: Optional[dict[str, str]] = None,
        json: Any = None,
        prefer: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        if not self.configured:
            raise DatabaseError(
                "Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_SECRET_KEY di backend/.env."
            )
        headers = {"Prefer": prefer} if prefer else None
        try:
            response = await self._get_client().request(method, f"/{table}", params=params, json=json, headers=headers)
        except httpx.HTTPError as exc:
            logger.error("Supabase tidak terjangkau (%s): %s", type(exc).__name__, exc)
            raise DatabaseError(
                "Tidak bisa terhubung ke Supabase. Cek koneksi internet, SUPABASE_URL, "
                "dan pastikan project Supabase tidak sedang paused."
            ) from exc

        if response.status_code < 400:
            if not response.content:
                return []
            data = response.json()
            return data if isinstance(data, list) else [data]

        try:
            body = response.json()
        except ValueError:
            body = {}
        code = str(body.get("code", "")) if isinstance(body, dict) else ""
        detail = body.get("message", "") if isinstance(body, dict) else ""
        logger.error("Supabase %s %s -> %s %s %s", method, table, response.status_code, code, detail)

        if response.status_code == 409 and code == "23505":
            raise DuplicateError("Data sudah ada.")
        if code == "42501":
            # Sejak 30 Okt 2026 tabel baru di schema public tidak otomatis di-GRANT ke service_role.
            raise DatabaseError(
                "Tabel Supabase ada tapi belum diberi izin untuk service_role. "
                "Jalankan ulang backend/supabase_schema.sql (bagian GRANT) di SQL Editor Supabase."
            )
        if response.status_code in (401, 403):
            raise DatabaseError(
                "Supabase menolak akses. Periksa SUPABASE_SECRET_KEY di backend/.env "
                "(harus secret key / service_role, bukan publishable/anon key)."
            )
        if response.status_code == 404 or code in ("PGRST205", "42P01"):
            raise DatabaseError(
                "Tabel Supabase belum dibuat. Jalankan backend/supabase_schema.sql di SQL Editor Supabase."
            )
        raise DatabaseError(f"Supabase error {response.status_code}. Lihat log backend untuk detailnya.")

    # --------------------------------------------------------------- operasi
    @staticmethod
    def _filters(eq: dict[str, Any]) -> dict[str, str]:
        return {column: f"eq.{value}" for column, value in eq.items()}

    async def select_one(self, table: str, *, columns: str = "*", **eq: Any) -> Optional[dict[str, Any]]:
        rows = await self._request("GET", table, params={"select": columns, "limit": "1", **self._filters(eq)})
        return rows[0] if rows else None

    async def select_many(self, table: str, *, columns: str = "*", **eq: Any) -> list[dict[str, Any]]:
        return await self._request("GET", table, params={"select": columns, **self._filters(eq)})

    async def delete(self, table: str, **eq: Any) -> None:
        """DELETE ... WHERE kolom = nilai. Wajib ada minimal satu filter agar tidak menghapus seluruh tabel."""
        if not eq:
            raise ValueError("delete() butuh minimal satu filter")
        await self._request("DELETE", table, params=self._filters(eq))

    async def insert(self, table: str, row: dict[str, Any]) -> dict[str, Any]:
        rows = await self._request("POST", table, json=row, prefer="return=representation")
        return rows[0] if rows else row

    async def insert_ignore(self, table: str, row: dict[str, Any], on_conflict: str) -> Optional[dict[str, Any]]:
        """INSERT ... ON CONFLICT DO NOTHING. Mengembalikan None bila barisnya sudah ada."""
        rows = await self._request(
            "POST",
            table,
            params={"on_conflict": on_conflict},
            json=row,
            prefer="resolution=ignore-duplicates,return=representation",
        )
        return rows[0] if rows else None

    async def upsert(self, table: str, row: dict[str, Any], on_conflict: str) -> dict[str, Any]:
        """INSERT ... ON CONFLICT DO UPDATE. Hanya kolom yang ada di `row` yang ditimpa."""
        rows = await self._request(
            "POST",
            table,
            params={"on_conflict": on_conflict},
            json=row,
            prefer="resolution=merge-duplicates,return=representation",
        )
        return rows[0] if rows else row

    async def ping(self) -> None:
        """Cek koneksi + kunci + keberadaan tabel. Melempar DatabaseError bila gagal."""
        await self._request("GET", "users", params={"select": "user_id", "limit": "1"})
        await self._request("GET", "user_states", params={"select": "user_id", "limit": "1"})
