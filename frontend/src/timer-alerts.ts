import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from "expo-audio";

// Bunyi alarm (expo-audio) untuk timer di mode masak.
// Notifikasi saat timer habis dijadwalkan terpisah lewat scheduleCookTimer (src/notifications.ts).

const alarmSource = require("../assets/sounds/timer-alarm.wav");

let player: AudioPlayer | null = null;

/** Panggil sekali saat layar masak dibuka: bunyi tetap keluar walau iPhone dalam mode senyap. */
export async function prepareTimerAlerts() {
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" });
  } catch {
    /* mode audio tidak didukung di platform ini */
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
