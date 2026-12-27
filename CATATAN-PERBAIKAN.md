# Catatan perbaikan Mealicious

## A. Warna disesuaikan dengan Figma
Palet diambil dari frame Figma (fill/stroke/teks yang paling banyak dipakai):
primary #A43716, primaryContainer #FFDBD1, secondary #4E6B56, secondaryContainer #CAEBD1,
tertiaryContainer #FFDCC4, onSurface #1B1B21, onSurfaceVariant #58423C, surface #FCF8FF,
surfaceContainer #F5F2FB, surfaceContainerHighest #EAE7EF, outlineVariant #DFC0B7, error #BA1A1A.

- `src/theme.ts`: semua token diganti ke palet Figma (+ token baru: card, brandPrimaryContainer,
  brandSecondaryContainer, onBrand*Container, subtle).
- Kartu resep dan tab bar jadi putih (seperti kartu Figma).
- Kartu "Stok dapur" di Beranda: hijau muda (secondaryContainer) dengan teks gelap.
- Kartu "Tip hari ini": primaryContainer (peach pink) dengan teks gelap.
- Banner offline: tertiaryContainer (peach) dengan teks gelap.
- Bintang rating: warna primary.
- Tata letak, teks, dan fitur tidak diubah.

## B. Error yang diperbaiki
1. `.env` ada di folder induk, padahal Expo membacanya dari `frontend/`. Akibatnya alamat backend
   kosong dan aplikasi langsung "offline". Sekarang ada `frontend/.env`.
2. Versi paket `expo-*` bertanda `*` (bisa menarik SDK lain saat install ulang, yang membuat
   Expo Go gagal). Sekarang dikunci `~58.x` sesuai package-lock.
3. Saat aplikasi dibuka, 5 request berjalan bersamaan dan masing-masing membuat akun tamu sendiri.
   Sekarang hanya satu akun tamu dibuat (`src/api.ts`).
4. Pengingat harian memakai trigger CALENDAR (hanya iOS) dan terjadwal ulang tiap aplikasi dibuka
   (menumpuk). Sekarang DAILY dengan identifier tetap (`src/app-state.tsx`).
5. `expo-notifications` memunculkan error di Expo Go Android. Sekarang dimuat hanya kalau didukung
   (`src/notifications.ts`), dan layar Mode Masak menampilkan pesan jelas.
6. Sensor gerak dibungkus try/catch supaya tidak menjatuhkan aplikasi di perangkat tanpa sensor.
7. Teks "tarik layar untuk mencoba lagi" tidak ada fungsinya (`refreshControl={undefined}`).
   Sekarang tarik-untuk-segarkan benar-benar jalan (`src/components/ui.tsx`).
8. `tsconfig.json`: `baseUrl` (deprecated di TypeScript 6) dihapus supaya `npm run typecheck` tidak error.
9. Backend: timeout MongoDB 3 detik (sebelumnya menggantung ~30 detik kalau MongoDB mati).
10. `backend/requirments.txt` (salah ketik, berisi paket yang tidak ada di PyPI) dan
    `backend/python.ini` (duplikat) dihapus. Pakai `requirements.txt`.

## C. Fitur baru: masuk (login) dan daftar (sign up) dengan email + kata sandi
- Backend `server.py`: `/api/auth/register`, `/api/auth/login`, `/api/auth/refresh`, `/api/auth/me`; koleksi `users`
  dengan indeks unik email; `/api/auth/guest` dihapus.
- Kata sandi: PBKDF2-SHA256 600.000 putaran + salt acak (`backend/passwords.py`, hanya pustaka standar Python,
  tidak ada dependensi baru). Perbandingan waktu-konstan; hash tiruan dipakai untuk email yang tidak ada.
- Pembatas login: 5 gagal / 15 menit per email + IP (HTTP 429).
- Error database (MongoDB mati) kini dijawab 503 dengan pesan jelas.
- Frontend: `src/auth.tsx` (AuthProvider), `app/login.tsx` (tab Masuk/Daftar, mata kata sandi, validasi),
  penjaga rute di `app/_layout.tsx`, splash menuju /login atau beranda, tombol Keluar + sapaan nama di Beranda/Profil.
- `src/api.ts`: login/register/me/logout, refresh token sekali jalan, timeout 15 detik, pesan error ramah,
  cache dihapus saat keluar. Tetap bisa dibuka offline bila pernah masuk.
