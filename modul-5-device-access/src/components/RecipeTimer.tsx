// 1.1 IMPORTS SECTION
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from "react-native";

// 1.2 HELPER
// Alert bawaan React Native tidak tampil di web, jadi pakai window.alert di web
const notify = (title: string, message: string) => {
  if (Platform.OS === "web") {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

// Ubah detik jadi "mm:ss" (contoh 125 -> "02:05")
const formatWaktu = (totalDetik: number): string => {
  const menit = Math.floor(totalDetik / 60);
  const detik = totalDetik % 60;
  return `${String(menit).padStart(2, "0")}:${String(detik).padStart(2, "0")}`;
};

// File suara alarm (folder assets ada di luar src, jadi pakai path relatif)
const alarmSource = require("../../assets/sounds/alarm.wav");

interface RecipeTimerProps {
  name: string; // nama resep -> dipakai untuk menamai timer
  cookTime: number; // lama masak (menit)
}

// 1.3 EXPORT FUNCTION
export default function RecipeTimer({ name, cookTime }: RecipeTimerProps) {
  const totalDetik = cookTime * 60;

  const [sisaDetik, setSisaDetik] = useState(totalDetik);
  const [berjalan, setBerjalan] = useState(false);
  const [selesai, setSelesai] = useState(false);

  // Player dibuat saat pertama kali dibutuhkan (bukan di setiap kartu sejak awal)
  const player = useRef<AudioPlayer | null>(null);

  const bunyikanAlarm = async () => {
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
      if (!player.current) {
        player.current = createAudioPlayer(alarmSource);
      }
      await player.current.seekTo(0); // ulang dari awal supaya bisa dibunyikan lagi
      player.current.play();
    } catch {
      // kalau suara gagal diputar, getaran tetap jalan
    }
    Vibration.vibrate([0, 500, 300, 500]);
  };

  const matikanAlarm = () => {
    try {
      player.current?.pause();
    } catch {
      // abaikan
    }
  };

  // Timer: kurangi 1 detik tiap detik selama berjalan
  useEffect(() => {
    if (!berjalan) return;
    const id = setInterval(() => {
      setSisaDetik((s) => Math.max(s - 1, 0));
    }, 1000);
    return () => clearInterval(id); // cleanup: hentikan interval saat jeda / kartu dilepas
  }, [berjalan]);

  useEffect(() => {
    if (berjalan && sisaDetik === 0) {
      setBerjalan(false);
      setSelesai(true);
      bunyikanAlarm();
      notify("Waktu habis!", `${name} sudah matang.`);
    }
  }, [sisaDetik, berjalan]);

  useEffect(() => {
    return () => {
      try {
        player.current?.remove();
      } catch {
        // abaikan
      }
      player.current = null;
    };
  }, []);

  const mulaiJeda = () => {
    if (sisaDetik === 0) return;
    matikanAlarm();
    setSelesai(false);
    setBerjalan((b) => !b);
  };

  const reset = () => {
    matikanAlarm();
    setSisaDetik(totalDetik);
    setBerjalan(false);
    setSelesai(false);
  };

  // Mode uji cepat: 10 detik, supaya alarm bisa didemokan tanpa menunggu menit-an
  const uji10Detik = () => {
    matikanAlarm();
    setSisaDetik(10);
    setSelesai(false);
    setBerjalan(true);
  };

  const labelTombol = berjalan
    ? "Jeda"
    : sisaDetik === totalDetik
      ? `Mulai Timer ${cookTime} menit`
      : "Lanjut";

  return (
    <View style={styles.box}>
      <Text style={styles.label}>Timer {name}</Text>
      <Text style={[styles.time, selesai && styles.timeDone]}>
        {formatWaktu(sisaDetik)}
      </Text>
      {selesai ? <Text style={styles.done}>Sudah matang!</Text> : null}

      <View style={styles.row}>
        <Pressable style={[styles.button, styles.flex]} onPress={mulaiJeda}>
          <Text style={styles.buttonText}>{labelTombol}</Text>
        </Pressable>
        <Pressable style={styles.buttonOutline} onPress={reset}>
          <Text style={styles.buttonOutlineText}>Reset</Text>
        </Pressable>
      </View>

      {selesai ? (
        <Pressable style={styles.stopButton} onPress={matikanAlarm}>
          <Text style={styles.buttonText}>Matikan Alarm</Text>
        </Pressable>
      ) : null}

      <Pressable onPress={uji10Detik}>
        <Text style={styles.link}>Tes 10 detik</Text>
      </Pressable>
    </View>
  );
}

// 1.4 STYLESHEET SECTION
const styles = StyleSheet.create({
  box: {
    backgroundColor: "#fff7ed",
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    alignItems: "center",
  },
  label: { fontSize: 13, fontWeight: "bold", color: "#9a3412" },
  time: {
    fontSize: 36,
    fontWeight: "bold",
    color: "#9a3412",
    fontVariant: ["tabular-nums"],
  },
  timeDone: { color: "#16a34a" },
  done: { fontSize: 14, fontWeight: "bold", color: "#16a34a", marginBottom: 4 },
  row: { flexDirection: "row", gap: 8, alignSelf: "stretch", marginTop: 4 },
  flex: { flex: 1 },
  button: {
    backgroundColor: "#ea580c",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonText: { color: "#ffffff", fontWeight: "bold" },
  buttonOutline: {
    borderWidth: 1.5,
    borderColor: "#ea580c",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonOutlineText: { color: "#ea580c", fontWeight: "bold" },
  stopButton: {
    backgroundColor: "#dc2626",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    alignSelf: "stretch",
    marginTop: 8,
  },
  link: { color: "#ea580c", fontSize: 12, marginTop: 8, textDecorationLine: "underline" },
});
