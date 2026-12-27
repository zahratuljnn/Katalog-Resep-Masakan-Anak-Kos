<<<<<<< HEAD
# Mealicious

Aplikasi mobile Expo + React Native TypeScript dengan backend FastAPI dan MongoDB.

## Struktur
- `frontend/`: aplikasi Expo Router.
- `backend/`: API FastAPI (`server.py`): daftar & masuk dengan email + kata sandi, resep, favorit, pantry, daftar belanja, toko terdekat.
  `passwords.py` berisi hash password dan pembatas percobaan login (`pytest test_passwords.py`).

## 1. Menjalankan backend

Butuh Python 3.10+ dan MongoDB yang menyala (default `mongodb://localhost:27017`).

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn server:app --reload --host 0.0.0.0 --port 8000
```

Cek di browser: `http://127.0.0.1:8000/health` harus menjawab `{"status":"ok"}`.
Kalau MongoDB belum menyala, API gagal dalam 3 detik dan aplikasi menampilkan "Mode offline".

## 2. Menjalankan frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

Isi `frontend/.env` (file ini HARUS ada di folder `frontend`, bukan di folder induk):

```
EXPO_PUBLIC_BACKEND_URL=http://IP-LAN-KOMPUTER:8000
```

- Android Emulator: `http://10.0.2.2:8000`
- iOS Simulator: `http://127.0.0.1:8000`
- HP fisik: `http://IP-LAN-KOMPUTER:8000` (lihat `ipconfig`, bagian IPv4)

Lalu:

```powershell
npx expo install --fix
npx expo start -c
```

Scan QR dengan **Expo Go**.

## 3. Kalau Expo Go tidak bisa membuka aplikasi

1. **Versi Expo Go.** Proyek ini memakai Expo SDK 58. Kalau Expo Go menampilkan
   "Project is incompatible with this version of Expo Go", perbarui Expo Go dari
   Play Store / App Store. Cek versi SDK yang didukung di Expo Go (menu Settings).
2. **Satu jaringan.** HP dan komputer harus di Wi-Fi yang sama. Wi-Fi kampus/kos yang
   memisahkan perangkat (client isolation) akan memblokir koneksi. Solusinya:
   `npx expo start --tunnel` (butuh paket `@expo/ngrok`, Expo akan menawarkan memasangnya),
   atau pakai hotspot HP.
3. **Firewall Windows.** Izinkan port **8081** (Metro) dan **8000** (backend). Saat pertama
   kali menjalankan, jawab "Allow access" pada jendela Windows Defender Firewall.
4. **Bersihkan cache.** `npx expo start -c`. Kalau masih aneh: hapus folder `node_modules`
   dan `.expo`, lalu `npm install`.
5. **Samakan versi paket.** `npx expo install --fix`, lalu `npx expo-doctor`.
   Kalau ada peringatan soal `react-native-reanimated`, jalankan
   `npx expo install react-native-reanimated react-native-worklets`.
6. **Backend tidak terjangkau** (aplikasi terbuka tapi "Mode offline"): buka
   `http://IP-KOMPUTER:8000/health` dari browser di HP. Kalau tidak terbuka, penyebabnya
   firewall/jaringan, bukan kode.

## 4. Pemeriksaan

```powershell
npm run typecheck
npx expo-doctor
```

## Catatan
- Jangan isi backend URL dengan `localhost` saat membuka dari HP fisik: `localhost` menunjuk ke HP itu sendiri.
- Ganti `JWT_SECRET` sebelum dipakai publik.
- Akun (nama, email, hash kata sandi) disimpan di koleksi `users` MongoDB. Kata sandi tidak pernah disimpan polos: PBKDF2-SHA256 600.000 putaran + salt acak.
- Login dibatasi 5 kali gagal per 15 menit untuk tiap email dan alamat IP.
- Token masuk disimpan di Expo SecureStore (HP) dan cache di AsyncStorage; cache dihapus saat keluar.
- Notifikasi lokal tidak didukung di **Expo Go Android** (batasan Expo sejak SDK 53). Di iPhone
  (Expo Go) atau development build Android, notifikasi berjalan. Di Expo Go Android, tombol
  pengingat menampilkan pesan penjelasan, bukan error.
- Endpoint toko terdekat berisi data contoh, bukan hasil peta live.

## 5. Masuk dan daftar

- Layar `frontend/app/login.tsx`: tab **Masuk** dan **Daftar** (nama, email, kata sandi, ulangi kata sandi).
- Endpoint: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `GET /api/auth/me`.
- Semua endpoint data (`/api/home`, `/api/recipes`, dst.) butuh token. Belum masuk -> otomatis diarahkan ke `/login`.
- Tombol Google, Apple, Link Ajaib, dan Biometrik di layar masuk masih "segera hadir".
- Tombol **Keluar** ada di tab Profil.
- Akun tamu lama (dari versi sebelumnya) tidak dipakai lagi; data lamanya tidak ikut pindah ke akun baru.
=======
<<<<<<< HEAD
# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
=======
# Katalog-Resep-Masakan-Anak-Kos
>>>>>>> 64cf1eb2811150a43b9d2e67d8b69bcf6817f530
>>>>>>> 9ba6c1eda1464b4deb33386d5069b09bda2b1308
