import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from "expo-audio";
import { Platform } from "react-native";

import { getNotifications } from "@/src/notifications";

// Bunyi alarm + notifikasi pop-up untuk timer masakan.
// - Bunyi (expo-audio): diputar saat timer habis ketika aplikasi sedang dibuka.
// - Notifikasi lokal: dijadwalkan saat timer mulai, jadi tetap muncul walau aplikasi di background / layar mati.

const TIMER_CHANNEL = "cooking-timer";
const alarmSource = require("../assets/sounds/timer-alarm.wav");

let player: AudioPlayer | null = null;
let channelReady = false;

/** Panggil sekali saat layar timer dibuka (atau sebelum timer pertama dimulai). */
export async function prepareTimerAlerts() {
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" });
  } catch {
    /* mode audio tidak didukung di platform ini */
  }
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== "granted") await Notifications.requestPermissionsAsync();
    if (Platform.OS === "android" && !channelReady) {
      await Notifications.setNotificationChannelAsync(TIMER_CHANNEL, {
        name: "Timer masak",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 400, 200, 400],
      });
      channelReady = true;
    }
  } catch {
    /* izin ditolak atau simulator: timer tetap jalan tanpa notifikasi */
  }
}

/** Jadwalkan notifikasi "timer selesai". Mengembalikan id jadwal (simpan untuk dibatalkan). */
export async function scheduleTimerNotification(timerId: string, label: string, seconds: number): Promise<string | null> {
  const Notifications = getNotifications();
  if (!Notifications || seconds < 1) return null;
  try {
    await prepareTimerAlerts();
    return await Notifications.scheduleNotificationAsync({
      identifier: `timer-${timerId}`, // id tetap: jadwal lama untuk timer yang sama diganti, bukan menumpuk
      content: {
        title: "Timer selesai! ⏰",
        body: label,
        data: { kind: "timer", timerId },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.ceil(seconds), channelId: TIMER_CHANNEL },
    });
  } catch {
    return null;
  }
}

/** Batalkan notifikasi saat timer di-pause, di-reset, atau dihapus. */
export async function cancelTimerNotification(timerId: string) {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(`timer-${timerId}`);
    await Notifications.dismissNotificationAsync(`timer-${timerId}`);
  } catch {
    /* sudah tidak ada */
  }
}

/** Putar bunyi alarm (berulang sampai stopTimerAlarm dipanggil). */
export function playTimerAlarm(loop = true) {
  try {
    if (!player) player = createAudioPlayer(alarmSource);
    player.loop = loop;
    void player.seekTo(0);
    player.play();
  } catch {
    /* gagal memutar bunyi: abaikan, notifikasi tetap ada */
  }
}

export function stopTimerAlarm() {
  try {
    player?.pause();
    void player?.seekTo(0);
  } catch {
    /* ignore */
  }
}

/** Lepas pemutar saat layar ditutup. */
export function releaseTimerAlarm() {
  try {
    player?.remove();
  } catch {
    /* ignore */
  }
  player = null;
}
