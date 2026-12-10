/*
==========================================
MODUL 5 - DEVICE ACCESS: LOCATION / GPS (expo-location)
Fitur: "Warung Terdekat" - ambil koordinat pengguna lalu cari warung makan
murah di sekitarnya lewat Google Maps.

TABLE OF CONTENTS
1.1 IMPORTS SECTION
1.2 EXPORT DEFAULT FUNCTION
    - state
    - ambilLokasi()  : izin -> ambil koordinat
    - cariWarung()   : buka Google Maps dengan koordinat
    - render         : conditional rendering (null / ditolak / berhasil)
1.3 STYLESHEET SECTION
==========================================
*/

// 1.1 IMPORTS SECTION
import * as Location from "expo-location";
import { Stack } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

// 1.2 EXPORT DEFAULT FUNCTION
export default function LokasiScreen() {
  // State: lokasi bernilai null sampai pengguna menekan tombol & mengizinkan
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [status, setStatus] = useState<Location.PermissionStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Langkah 1: minta izin (permission) -> Langkah 2: ambil koordinat
  const ambilLokasi = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const { status: izin } = await Location.requestForegroundPermissionsAsync();
      setStatus(izin);

      if (izin !== Location.PermissionStatus.GRANTED) {
        setErrorMsg("Izin lokasi ditolak, jadi lokasimu belum bisa dibaca.");
        return;
      }

      const hasil = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation(hasil);
    } catch {
      setErrorMsg("Gagal mengambil lokasi. Pastikan GPS/Location menyala.");
    } finally {
      setLoading(false); // selalu dijalankan: sukses maupun gagal
    }
  };

  // Buka Google Maps yang sudah terpusat di koordinat pengguna
  const cariWarung = () => {
    if (!location) return;
    const { latitude, longitude } = location.coords;
    Linking.openURL(
      `https://www.google.com/maps/search/warung+makan+murah/@${latitude},${longitude},15z`,
    );
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: true, title: "Warung Terdekat" }} />

      <Text style={styles.title}>Cari warung murah di dekatmu</Text>
      <Text style={styles.subtitle}>
        Anak kos butuh makan hemat. Aplikasi membaca lokasimu lalu membuka peta
        warung makan terdekat.
      </Text>

      <Pressable style={styles.button} onPress={ambilLokasi} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.buttonText}>Ambil Lokasi Saya</Text>
        )}
      </Pressable>

      {/* Conditional rendering: pesan error / izin ditolak */}
      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          {status === Location.PermissionStatus.DENIED ? (
            <Pressable onPress={() => Linking.openSettings()}>
              <Text style={styles.link}>Buka Pengaturan untuk mengizinkan</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Conditional rendering: data lokasi hanya tampil kalau sudah ada (tidak null) */}
      {location ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Lokasimu saat ini</Text>
          <Text style={styles.row}>Latitude : {location.coords.latitude.toFixed(5)}</Text>
          <Text style={styles.row}>Longitude: {location.coords.longitude.toFixed(5)}</Text>
          <Text style={styles.row}>
            Akurasi  : {location.coords.accuracy != null ? `±${Math.round(location.coords.accuracy)} m` : "-"}
          </Text>

          <Pressable style={styles.buttonOutline} onPress={cariWarung}>
            <Text style={styles.buttonOutlineText}>Cari Warung Terdekat</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

// 1.3 STYLESHEET SECTION
const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#fff7ed" },
  title: { fontSize: 22, fontWeight: "bold", color: "#9a3412" },
  subtitle: { fontSize: 14, color: "#78716c", marginTop: 4, marginBottom: 16 },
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
    marginTop: 12,
  },
  buttonOutlineText: { color: "#ea580c", fontWeight: "bold" },
  errorBox: {
    backgroundColor: "#fee2e2",
    padding: 12,
    borderRadius: 10,
    marginTop: 12,
  },
  errorText: { color: "#991b1b" },
  link: { color: "#ea580c", fontWeight: "bold", marginTop: 6 },
  card: {
    backgroundColor: "#ffffff",
    padding: 16,
    borderRadius: 16,
    marginTop: 16,
    elevation: 3,
  },
  cardTitle: { fontSize: 16, fontWeight: "bold", color: "#0f172a", marginBottom: 6 },
  row: { fontSize: 14, color: "#334155", fontFamily: "monospace" },
});
