import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";

import { api } from "@/src/api";
import { ensurePermission, getNotifications, notificationsAvailable } from "@/src/notifications";

// MODUL 6 - Pendaftaran Token Push (ExponentPushToken)
// Empat langkah dari modul: (1) perangkat fisik, (2) channel Android, (3) izin, (4) ambil token.
// Channel Android dibuat di ensurePermission() (notifications.ts), tepat sebelum izin diminta.

export type PushTokenResult =
  | { ok: true; token: string; synced: boolean }
  | { ok: false; reason: "unavailable" | "not-device" | "denied" | "no-project" | "error"; message: string };

// ask=false: diam-diam (tanpa dialog izin), dipakai otomatis setelah login. ask=true: dari tombol di Profil.
export async function registerForPushNotificationsAsync(ask = true): Promise<PushTokenResult> {
  const N = getNotifications();
  if (!notificationsAvailable || !N) {
    return { ok: false, reason: "unavailable", message: "Push tidak tersedia di Expo Go Android. Pakai development build, atau iPhone dengan Expo Go." };
  }
  // 1. Emulator/simulator tidak punya token push
  if (!Device.isDevice) {
    return { ok: false, reason: "not-device", message: "Token push hanya bisa diambil di HP asli, bukan emulator." };
  }
  // 2 + 3. Channel Android + izin pengguna
  if (!(await ensurePermission(ask))) {
    return { ok: false, reason: "denied", message: "Izin notifikasi belum diberikan. Aktifkan di Pengaturan HP." };
  }
  // 4. Token unik perangkat, butuh projectId proyek Expo/EAS
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    return { ok: false, reason: "no-project", message: "projectId belum ada. Jalankan `npx eas init` agar app.json terisi extra.eas.projectId." };
  }
  try {
    const { data } = await N.getExpoPushTokenAsync({ projectId });
    // Kirim ke backend supaya server bisa mengirim push ke perangkat ini (tabel push_tokens).
    let synced = false;
    if (Platform.OS === "android" || Platform.OS === "ios") {
      try { synced = (await api.registerPushToken(data, Platform.OS)).registered; } catch { synced = false; }
    }
    return { ok: true, token: data, synced };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Gagal mengambil token.";
    return { ok: false, reason: "error", message: Platform.OS === "android" ? `${detail} (Android butuh konfigurasi FCM/google-services.json)` : detail };
  }
}
