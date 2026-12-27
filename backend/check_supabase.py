"""Cek koneksi backend ke Supabase.  Pakai:  python check_supabase.py

Mengecek: URL & key terisi, jenis key benar (secret, bukan publishable/anon), Supabase terjangkau,
dan tabel `users` + `user_states` sudah dibuat dan boleh diakses. Tidak pernah mencetak isi key.
(Sengaja tidak bernama test_*.py supaya tidak ikut dijalankan pytest.)
"""

import asyncio
import base64
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

from supabase_db import DatabaseError, Supabase  # noqa: E402


def safe_url(url: str) -> str:
    """Tampilkan hanya skema + host. Kalau yang tertempel connection string, password-nya tidak ikut tercetak."""
    if not url:
        return "(kosong)"
    parts = urlsplit(url)
    return f"{parts.scheme}://{parts.hostname}" if parts.hostname else "(format tidak dikenal)"


def key_problem(key: str) -> str:
    if key.startswith("sb_publishable_"):
        return "Ini PUBLISHABLE key. Backend butuh SECRET key (sb_secret_...)."
    if key.startswith("eyJ"):
        try:
            payload = key.split(".")[1]
            role = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))).get("role")
        except Exception:
            return ""
        if role == "anon":
            return "Ini key ANON (publik). Backend butuh service_role atau secret key (sb_secret_...)."
    return ""


async def main() -> int:
    db = Supabase()
    print(f"SUPABASE_URL        : {safe_url(db.url)}")
    kinds = {"sb_secret_": "secret key baru", "sb_publishable_": "publishable key", "eyJ": "key lama (JWT)"}
    kind = next((label for prefix, label in kinds.items() if db.key.startswith(prefix)), "(kosong)" if not db.key else "format tidak dikenal")
    print(f"SUPABASE_SECRET_KEY : {kind}")
    if db.url and not db.url.startswith(("http://", "https://")):
        print("\nGAGAL: SUPABASE_URL harus berupa Project URL (https://xxxx.supabase.co), "
              "bukan connection string Postgres. Cari di Project Settings -> API.")
        return 1
    if not db.configured:
        print("\nGAGAL: SUPABASE_URL dan SUPABASE_SECRET_KEY belum terisi di backend/.env")
        return 1
    problem = key_problem(db.key)
    if problem:
        print(f"\nGAGAL: {problem}")
        return 1
    try:
        await db.ping()
    except DatabaseError as exc:
        print(f"\nGAGAL: {exc.message}")
        return 1
    finally:
        await db.aclose()
    print("\nOK: Supabase terhubung, tabel users & user_states siap dipakai.")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
