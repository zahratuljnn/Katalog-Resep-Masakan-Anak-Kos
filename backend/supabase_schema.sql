-- =====================================================================
-- Skema database Mealicious untuk Supabase (Postgres)
-- Jalankan SEKALI di: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Aman dijalankan ulang (idempotent).
-- =====================================================================

-- Akun pengguna. Kata sandi disimpan sebagai hash PBKDF2 (lihat passwords.py), tidak pernah polos.
create table if not exists public.users (
  user_id       text primary key,
  name          text        not null,
  email         text        not null unique,   -- backend selalu menyimpannya huruf kecil
  password_hash text        not null,
  created_at    timestamptz not null default now()
);

-- Satu baris per pengguna: favorit, bahan di dapur (pantry), dan daftar belanja.
-- Isinya sama dengan dokumen "user_states" di versi MongoDB (array JSON).
create table if not exists public.user_states (
  user_id    text primary key,
  favorites  jsonb       not null default '[]'::jsonb,
  pantry     jsonb       not null default '[]'::jsonb,
  shopping   jsonb       not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Token push perangkat (Expo Push Token) untuk notifikasi jarak jauh. Satu pengguna boleh punya banyak perangkat.
create table if not exists public.push_tokens (
  token      text primary key,
  user_id    text        not null,
  platform   text        not null default 'android',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_id_idx on public.push_tokens (user_id);

-- KEAMANAN: aktifkan RLS tanpa policy apa pun, dan cabut akses anon/authenticated.
-- Artinya hanya backend (memakai secret key / service_role) yang bisa membaca & menulis.
-- Siapa pun yang memegang publishable/anon key TIDAK bisa melihat tabel ini (ada hash kata sandi di dalamnya).
alter table public.users       enable row level security;
alter table public.user_states enable row level security;
alter table public.push_tokens enable row level security;

revoke all on table public.users       from anon, authenticated;
revoke all on table public.user_states from anon, authenticated;
revoke all on table public.push_tokens from anon, authenticated;

-- Sejak 30 Okt 2026, tabel baru di schema public tidak otomatis diberi izin ke service_role
-- (service_role melewati RLS, tapi TIDAK melewati GRANT). Tanpa baris ini backend kena error 42501.
grant select, insert, update, delete on table public.users       to service_role;
grant select, insert, update, delete on table public.user_states to service_role;
grant select, insert, update, delete on table public.push_tokens to service_role;
