import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

import { storage } from "@/src/utils/storage";

type NotificationsModule = typeof import("expo-notifications");

// Expo Go di Android tidak lagi mendukung expo-notifications (sejak SDK 53): modulnya
// memunculkan error merah saat diimpor. Di iPhone (Expo Go) dan di development build
// Android, notifikasi lokal tetap jalan. Modul baru dimuat kalau memang didukung.
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
export const notificationsAvailable = Platform.OS !== "web" && !(Platform.OS === "android" && inExpoGo);

let cached: NotificationsModule | null | undefined;
 //..
export function getNotifications(): NotificationsModule | null {
  if (!notificationsAvailable) return null;
  if (cached === undefined) {
    try {
      cached = require("expo-notifications") as NotificationsModule;
    } catch {
      cached = null;
    }
  }
  return cached;
}

/* ------------------------------------------------------------------ */
/* Pengaturan                                                          */
/* ------------------------------------------------------------------ */

export type NotificationPrefs = {
  dinner: boolean; // pengingat makan malam harian
  dinnerHour: number; // jam pengingat makan malam (0-23)
  expiry: boolean; // bahan pantry hampir kedaluwarsa
  shopping: boolean; // daftar belanja yang belum dibeli
};

export const DEFAULT_PREFS: NotificationPrefs = { dinner: true, dinnerHour: 18, expiry: true, shopping: true };
export const DINNER_HOUR_OPTIONS = [17, 18, 19, 20];

const PREFS_KEY = "notif_prefs"; // sengaja bukan "cache_": tetap ada saat keluar akun (pengaturan perangkat)

export async function loadPrefs(): Promise<NotificationPrefs> {
  const stored = await storage.getItem<Record<string, unknown> | null>(PREFS_KEY, null);
  if (!stored || typeof stored !== "object") return DEFAULT_PREFS;
  const hour = Number(stored.dinnerHour);
  return {
    dinner: typeof stored.dinner === "boolean" ? stored.dinner : DEFAULT_PREFS.dinner,
    dinnerHour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULT_PREFS.dinnerHour,
    expiry: typeof stored.expiry === "boolean" ? stored.expiry : DEFAULT_PREFS.expiry,
    shopping: typeof stored.shopping === "boolean" ? stored.shopping : DEFAULT_PREFS.shopping,
  };
}

export async function savePrefs(prefs: NotificationPrefs) {
  await storage.setItem(PREFS_KEY, prefs as unknown as Record<string, unknown>);
}

/* ------------------------------------------------------------------ */
/* Channel Android + izin                                              */
/* ------------------------------------------------------------------ */

// Di Android, notifikasi baru "muncul pop up" (heads-up) kalau channel-nya berimportance MAX/HIGH.
// Channel default Expo hanya masuk ke bar notifikasi tanpa pop up, jadi kita buat channel sendiri.
const CHANNEL_REMINDER = "mealicious-reminders";
const CHANNEL_COOKING = "mealicious-cooking";
const BRAND_COLOR = "#A43716";

let channelsReady = false;
async function ensureChannels(N: NotificationsModule) {
  if (Platform.OS !== "android" || channelsReady) return;
  const base = {
    importance: N.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 200, 250],
    lightColor: BRAND_COLOR,
    sound: "default",
    lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
  };
  await N.setNotificationChannelAsync(CHANNEL_REMINDER, { name: "Pengingat Mealicious", description: "Makan malam, bahan hampir kedaluwarsa, dan daftar belanja", ...base });
  await N.setNotificationChannelAsync(CHANNEL_COOKING, { name: "Timer masak", description: "Pengingat saat timer langkah memasak habis", ...base });
  channelsReady = true;
}

// Channel harus ada SEBELUM izin diminta (syarat Android 13+)..
export async function ensurePermission(ask = true): Promise<boolean> {
  const N = getNotifications();
  if (!N) return false;
  try {
    await ensureChannels(N);
    const current = await N.getPermissionsAsync();
    if (current.granted) return true;
    if (!ask || !current.canAskAgain) return false;
    return (await N.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function hasPermission(): Promise<boolean> {
  return ensurePermission(false);
}

/* ------------------------------------------------------------------ */
/* Tujuan saat notifikasi diketuk                                      */
/* ------------------------------------------------------------------ */

const ALLOWED_ROUTE = /^\/(pantry|shopping|collections|recipe\/[\w-]+|cook\/[\w-]+|\(tabs\)(\/[\w-]+)?)$/;

export function routeFromResponse(response: { notification: { request: { content: { data?: unknown } } } } | null | undefined): string | null {
  const data = response?.notification?.request?.content?.data as { route?: unknown } | undefined;
  const route = typeof data?.route === "string" ? data.route : null;
  return route && ALLOWED_ROUTE.test(route) ? route : null;
}

/* ------------------------------------------------------------------ */
/* Penjadwalan                                                         */
/* ------------------------------------------------------------------ */

const ID_DINNER = "dinner-reminder";
const ID_SHOPPING = "shopping-reminder";
const ID_EXPIRY_PREFIX = "expiry-";
const ID_COOK = "cook-timer";
const MAX_EXPIRY_NOTIFICATIONS = 20; // iOS membatasi 64 notifikasi terjadwal per aplikasi
const EXPIRY_HOUR = 9;
const SHOPPING_HOUR = 16;

type SyncInput = {
  prefs: NotificationPrefs;
  pantry: Array<{ id: string; name: string; expires_at: string }>;
  shopping: Array<{ name: string; checked: boolean }>;
  suggestion?: { id: string; title: string } | null;
};

// Tanggal kedaluwarsa di pantry berupa teks bebas. Format yang dikenali:
// 2026-12-31, 31/12/2026, 31-12-2026, 31/12/26. Selain itu (mis. "Tidak dicatat") dilewati.
export function parseExpiry(text: string): Date | null {
  const value = (text || "").trim();
  let year: number, month: number, day: number;
  let match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) { year = +match[1]; month = +match[2]; day = +match[3]; }
  else if ((match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/))) {
    day = +match[1]; month = +match[2]; year = +match[3]; if (year < 100) year += 2000;
  } else return null;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function at(date: Date, hour: number) {
  const next = new Date(date);
  next.setHours(hour, 0, 0, 0);
  return next;
}

const isManaged = (id: string) => id === ID_DINNER || id === ID_SHOPPING || id.startsWith(ID_EXPIRY_PREFIX);

async function runSync(input: SyncInput) {
  const N = getNotifications();
  if (!N) return;
  if (!(await ensurePermission(true))) return;
  const { prefs, pantry, shopping, suggestion } = input;

  // Hapus jadwal lama (kecuali timer masak), lalu buat ulang: hasilnya selalu sesuai data terbaru.
  const scheduled = await N.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((item) => isManaged(item.identifier)).map((item) => N.cancelScheduledNotificationAsync(item.identifier)));

  if (prefs.dinner) {
    await N.scheduleNotificationAsync({
      identifier: ID_DINNER,
      content: {
        title: "Waktunya masak santai 🍳",
        body: suggestion ? `Malam ini coba ${suggestion.title}. Ketuk untuk lihat resepnya.` : "Cek Mealicious untuk ide makan malam kamu.",
        data: { route: suggestion ? `/recipe/${suggestion.id}` : "/(tabs)" },
        color: BRAND_COLOR,
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: prefs.dinnerHour, minute: 0, channelId: CHANNEL_REMINDER },
    });
  }

  const open = shopping.filter((item) => !item.checked);
  if (prefs.shopping && open.length) {
    const names = open.slice(0, 3).map((item) => item.name).join(", ");
    await N.scheduleNotificationAsync({
      identifier: ID_SHOPPING,
      content: {
        title: `${open.length} item belum dibeli 🛒`,
        body: `${names}${open.length > 3 ? ", dan lainnya" : ""}. Sekalian mampir ya.`,
        data: { route: "/shopping" },
        color: BRAND_COLOR,
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: SHOPPING_HOUR, minute: 0, channelId: CHANNEL_REMINDER },
    });
  }

  if (prefs.expiry) {
    const now = Date.now();
    const plans: Array<{ id: string; when: Date; title: string; body: string }> = [];
    for (const item of pantry) {
      const expiry = parseExpiry(item.expires_at);
      if (!expiry) continue;
      const dayBefore = at(new Date(expiry.getFullYear(), expiry.getMonth(), expiry.getDate() - 1), EXPIRY_HOUR);
      const sameDay = at(expiry, EXPIRY_HOUR);
      plans.push({ id: `${ID_EXPIRY_PREFIX}${item.id}-1`, when: dayBefore, title: "Bahan hampir kedaluwarsa ⏰", body: `${item.name} kedaluwarsa besok. Yuk masak hari ini!` });
      plans.push({ id: `${ID_EXPIRY_PREFIX}${item.id}-0`, when: sameDay, title: "Kedaluwarsa hari ini ⚠️", body: `${item.name} kedaluwarsa hari ini. Segera dimasak atau dibuang ya.` });
    }
    const upcoming = plans.filter((plan) => plan.when.getTime() > now + 5000).sort((a, b) => a.when.getTime() - b.when.getTime()).slice(0, MAX_EXPIRY_NOTIFICATIONS);
    for (const plan of upcoming) {
      await N.scheduleNotificationAsync({
        identifier: plan.id,
        content: { title: plan.title, body: plan.body, data: { route: "/pantry" }, color: BRAND_COLOR },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: plan.when, channelId: CHANNEL_REMINDER },
      });
    }
  }
}

// Sinkronisasi dijalankan satu per satu agar dua pemanggilan beruntun tidak saling tabrak.
let chain: Promise<void> = Promise.resolve();
export function syncReminders(input: SyncInput): Promise<void> {
  chain = chain.then(() => runSync(input)).catch(() => undefined);
  return chain;
}

// Dipakai saat keluar akun: jadwal milik akun sebelumnya tidak boleh muncul untuk akun lain.
export function clearAllReminders(): Promise<void> {
  chain = chain.then(async () => {
    const N = getNotifications();
    if (N) await N.cancelAllScheduledNotificationsAsync();
  }).catch(() => undefined);
  return chain;
}

/* ------------------------------------------------------------------ */
/* Timer masak & notifikasi uji coba                                   */
/* ------------------------------------------------------------------ */

export async function scheduleCookTimer(recipeId: string, recipeTitle: string, seconds: number): Promise<"ok" | "unavailable" | "denied"> {
  const N = getNotifications();
  if (!N) return "unavailable";
  if (!(await ensurePermission(true))) return "denied";
  try {
    await N.cancelScheduledNotificationAsync(ID_COOK);
    await N.scheduleNotificationAsync({
      identifier: ID_COOK,
      content: { title: "Timer selesai ⏱️", body: `Langkah berikutnya untuk ${recipeTitle} siap.`, data: { route: `/cook/${recipeId}` }, color: BRAND_COLOR },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(seconds)), repeats: false, channelId: CHANNEL_COOKING },
    });
    return "ok";
  } catch {
    return "denied";
  }
}

export async function cancelCookTimer() {
  try { await getNotifications()?.cancelScheduledNotificationAsync(ID_COOK); } catch { /* abaikan */ }
}

export async function sendTestNotification(): Promise<"ok" | "unavailable" | "denied"> {
  const N = getNotifications();
  if (!N) return "unavailable";
  if (!(await ensurePermission(true))) return "denied";
  try {
    await N.scheduleNotificationAsync({
      content: { title: "Notifikasi Mealicious aktif 🎉", body: "Kalau ini muncul sebagai pop up, pengingatmu sudah siap.", data: { route: "/(tabs)" }, color: BRAND_COLOR },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, repeats: false, channelId: CHANNEL_REMINDER },
    });
    return "ok";
  } catch {
    return "denied";
  }
}
