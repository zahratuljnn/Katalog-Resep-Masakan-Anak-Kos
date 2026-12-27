import Constants from "expo-constants";
import { useEffect, useSyncExternalStore } from "react";
import { Platform } from "react-native";

import { api } from "@/src/api";
import { ensurePermission, getNotifications, notificationsAvailable } from "@/src/notifications";

// Push jarak jauh: aplikasi meminta "Expo push token" ke Expo (yang meneruskannya lewat FCM di Android),
// lalu mendaftarkannya ke backend. Backend atau alat uji Expo memakai token itu untuk mengirim notifikasi dari luar HP.

export type PushStatus = "idle" | "registering" | "registered" | "unavailable" | "denied" | "error";
export type ReceivedPush = { title: string; body: string; at: number; remote: boolean };
export type PushState = { status: PushStatus; token: string | null; message: string | null; lastReceived: ReceivedPush | null };

let state: PushState = { status: "idle", token: null, message: null, lastReceived: null };
const listeners = new Set<() => void>();

function setState(patch: Partial<PushState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function usePushState(): PushState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

function describeError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error ?? "");
  if (/FirebaseApp|google-services|FCM|SERVICE_NOT_AVAILABLE|MISSING_INSTANCEID/i.test(text)) {
    return "Firebase belum terpasang di build ini. Pastikan google-services.json ada di folder frontend dan di app.json, lalu build ulang (lihat PANDUAN-PUSH.md).";
  }
  return text || "Pendaftaran token push gagal.";
}

let inFlight: Promise<void> | null = null;

async function doRegister(askPermission: boolean): Promise<void> {
  const Notifications = getNotifications();
  if (!notificationsAvailable || !Notifications) {
    setState({ status: "unavailable", message: "Push jarak jauh butuh aplikasi hasil build (APK), bukan Expo Go." });
    return;
  }
  setState({ status: "registering", message: null });
  const allowed = await ensurePermission(askPermission);
  if (!allowed) {
    setState({ status: "denied", message: "Izin notifikasi belum diberikan. Aktifkan di Pengaturan HP." });
    return;
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    setState({ status: "error", message: "projectId EAS tidak ditemukan (extra.eas.projectId di app.json)." });
    return;
  }
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.registerPushToken(data, Platform.OS === "ios" ? "ios" : "android");
    setState({ status: "registered", token: data, message: null });
  } catch (error) {
    setState({ status: "error", message: describeError(error) });
  }
}

/** Minta token push lalu daftarkan ke backend. Aman dipanggil berulang: panggilan yang sedang berjalan dipakai bersama. */
export function registerPushToken(askPermission = true): Promise<void> {
  if (!inFlight) inFlight = doRegister(askPermission).finally(() => { inFlight = null; });
  return inFlight;
}

/**
 * Dipasang sekali di root (NotificationRouter):
 * - mendaftarkan token push setiap kali pengguna masuk akun, dan
 * - mencatat notifikasi yang DITERIMA saat aplikasi terbuka (baik push jarak jauh maupun notifikasi lokal).
 * Ketukan pada notifikasi (perutean ke layar) ditangani NotificationRouter.
 */
export function usePushRegistration(signedIn: boolean) {
  useEffect(() => {
    if (signedIn) void registerPushToken(true);
    else setState({ status: "idle", token: null, message: null });
  }, [signedIn]);

  useEffect(() => {
    const Notifications = getNotifications();
    if (!Notifications) return;
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const { title, body } = notification.request.content;
      const trigger = notification.request.trigger as { type?: string } | null;
      setState({ lastReceived: { title: title ?? "", body: body ?? "", at: Date.now(), remote: trigger?.type === "push" } });
    });
    return () => subscription.remove();
  }, []);
}
