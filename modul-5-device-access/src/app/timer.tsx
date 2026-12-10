// 1.1 IMPORTS SECTION
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from "react-native";
import { recipes } from "../data/recipes";
import { Recipe } from "../types/recipe";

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

// 1.3 EXPORT DEFAULT FUNCTION
export default function TimerScreen() {
  // Hook expo-audio: memuat suara sekali, dilepas otomatis saat layar ditutup
  const player = useAudioPlayer(alarmSource);

  const [recipe, setRecipe] = useState<Recipe>(recipes[0]);
  const [sisaDetik, setSisaDetik] = useState(recipes[0].cookTime * 60);
  const [berjalan, setBerjalan] = useState(false);
  const [selesai, setSelesai] = useState(false);

  // Atur mode audio sekali saat layar dibuka
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {
    });
  }, []);
  const bunyikanAlarm = async () => {
    try {
      await player.seekTo(0);
      player.play();
    } catch {
    }
    Vibration.vibrate([0, 500, 300, 500]);
  };
  useEffect(() => {
    if (!berjalan) return;
    const id = setInterval(() => {
      setSisaDetik((s) => Math.max(s - 1, 0));
    }, 1000);
    return () => clearInterval(id); 
  }, [berjalan]);

  // Deteksi waktu habis
  useEffect(() => {
    if (berjalan && sisaDetik === 0) {
      setBerjalan(false);
      setSelesai(true);
      bunyikanAlarm();
      notify("Waktu habis!", `${recipe.name} sudah matang.`);
    }
  }, [sisaDetik, berjalan]);

  const pilihResep = (r: Recipe) => {
    player.pause();
    setRecipe(r);
    setSisaDetik(r.cookTime * 60);
    setBerjalan(false);
    setSelesai(false);
  };

  const mulaiJeda = () => {
    if (sisaDetik === 0) return;
    setSelesai(false);
    setBerjalan((b) => !b);
  };

  const reset = () => {
    player.pause();
    setSisaDetik(recipe.cookTime * 60);
    setBerjalan(false);
    setSelesai(false);
  };

  // Mode uji cepat: 10 detik, supaya alarm bisa didemokan tanpa menunggu menit-an
  const uji10Detik = () => {
    player.pause();
    setSisaDetik(10);
    setSelesai(false);
    setBerjalan(true);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: true, title: "Timer Masak" }} />

      <Text style={styles.title}>Jangan sampai gosong!</Text>
      <Text style={styles.subtitle}>Pilih resep, lalu mulai timer. Alarm berbunyi saat matang.</Text>

      {/* Pilih resep (lama masak mengikuti data resep) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        {recipes.map((r) => (
          <Pressable
            key={r.id}
            style={[styles.chip, r.id === recipe.id && styles.chipActive]}
            onPress={() => pilihResep(r)}
          >
            <Text style={[styles.chipText, r.id === recipe.id && styles.chipTextActive]}>
              {r.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.card}>
        <Text style={styles.recipeName}>{recipe.name}</Text>
        <Text style={styles.recipeInfo}>Lama masak: {recipe.cookTime} menit</Text>
        <Text style={[styles.time, selesai && styles.timeDone]}>{formatWaktu(sisaDetik)}</Text>
        {selesai ? <Text style={styles.done}>Sudah matang!</Text> : null}
      </View>

      <View style={styles.row}>
        <Pressable style={[styles.button, styles.flex]} onPress={mulaiJeda}>
          <Text style={styles.buttonText}>{berjalan ? "Jeda" : "Mulai"}</Text>
        </Pressable>
        <Pressable style={[styles.buttonOutline, styles.flex]} onPress={reset}>
          <Text style={styles.buttonOutlineText}>Reset</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <Pressable style={[styles.buttonOutline, styles.flex]} onPress={uji10Detik}>
          <Text style={styles.buttonOutlineText}>Tes 10 detik</Text>
        </Pressable>
        <Pressable style={[styles.buttonOutline, styles.flex]} onPress={bunyikanAlarm}>
          <Text style={styles.buttonOutlineText}>Tes Bunyi</Text>
        </Pressable>
      </View>

      {selesai ? (
        <Pressable style={styles.stopButton} onPress={() => player.pause()}>
          <Text style={styles.buttonText}>Matikan Alarm</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// 1.4 STYLESHEET SECTION
const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#fff7ed" },
  title: { fontSize: 22, fontWeight: "bold", color: "#9a3412" },
  subtitle: { fontSize: 14, color: "#78716c", marginTop: 4, marginBottom: 12 },
  chipScroll: { flexGrow: 0, marginBottom: 12 },
  chip: {
    backgroundColor: "#ffedd5",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 8,
  },
  chipActive: { backgroundColor: "#ea580c" },
  chipText: { fontSize: 12, color: "#7c2d12" },
  chipTextActive: { color: "#ffffff", fontWeight: "bold" },
  card: {
    backgroundColor: "#ffffff",
    padding: 20,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 12,
    elevation: 3,
  },
  recipeName: { fontSize: 18, fontWeight: "bold", color: "#0f172a" },
  recipeInfo: { fontSize: 13, color: "#64748b", marginTop: 2 },
  time: { fontSize: 56, fontWeight: "bold", color: "#9a3412", marginTop: 8, fontVariant: ["tabular-nums"] },
  timeDone: { color: "#16a34a" },
  done: { fontSize: 16, fontWeight: "bold", color: "#16a34a" },
  row: { flexDirection: "row", gap: 8, marginBottom: 8 },
  flex: { flex: 1 },
  button: {
    backgroundColor: "#ea580c",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonText: { color: "#ffffff", fontWeight: "bold" },
  buttonOutline: {
    borderWidth: 1.5,
    borderColor: "#ea580c",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonOutlineText: { color: "#ea580c", fontWeight: "bold" },
  stopButton: {
    backgroundColor: "#dc2626",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
});
