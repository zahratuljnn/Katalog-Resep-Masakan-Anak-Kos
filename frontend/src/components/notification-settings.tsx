import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { Alert, AppState, Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { DINNER_HOUR_OPTIONS, ensurePermission, hasPermission, notificationsAvailable, NotificationPrefs } from "@/src/notifications";
import { registerForPushNotificationsAsync } from "@/src/push-token";
import { makeStyles, useTheme } from "@/src/theme";

type ToggleKey = "dinner" | "expiry" | "shopping";

const ROWS: Array<{ key: ToggleKey; icon: keyof typeof Ionicons.glyphMap; title: string; sub: string }> = [
  { key: "dinner", icon: "restaurant-outline", title: "Pengingat makan malam", sub: "Rekomendasi resep setiap hari" },
  { key: "expiry", icon: "alarm-outline", title: "Bahan hampir kedaluwarsa", sub: "H-1 dan hari-H pukul 09.00 (isi tanggal di Pantry)" },
  { key: "shopping", icon: "cart-outline", title: "Daftar belanja", sub: "Pukul 16.00 kalau ada item belum dibeli" },
];

export function NotificationSettings() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { notifPrefs, updateNotifPrefs } = useMealicious();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);

  const checkPermission = useCallback(() => { void hasPermission().then(setAllowed); }, []);
  useEffect(() => {
    checkPermission();
    // Pengguna bisa mengubah izin lewat Pengaturan HP, lalu kembali ke aplikasi.
    const subscription = AppState.addEventListener("change", (next) => { if (next === "active") checkPermission(); });
    return () => subscription.remove();
  }, [checkPermission]);

  if (!notificationsAvailable) {
    return <View style={styles.wrap}><Text style={styles.heading}>Notifikasi</Text><View style={styles.notice}><Ionicons name="information-circle-outline" size={20} color={colors.brandSecondary} /><Text style={styles.noticeText}>Notifikasi tidak tersedia di sini. Di Expo Go Android, pakai development build; di iPhone atau HP dengan development build, fitur ini jalan penuh.</Text></View></View>;
  }

  const toggle = async (key: ToggleKey, value: boolean) => {
    if (value) {
      const ok = await ensurePermission(true);
      setAllowed(ok);
      if (!ok) {
        Alert.alert("Izin notifikasi dimatikan", "Aktifkan izin notifikasi untuk Mealicious di Pengaturan HP supaya pengingat bisa muncul.", [{ text: "Nanti", style: "cancel" }, { text: "Buka Pengaturan", onPress: () => { void Linking.openSettings(); } }]);
        return;
      }
    }
    updateNotifPrefs({ [key]: value } as Partial<NotificationPrefs>);
  };

  // MODUL 6: daftar token push perangkat ini (data asli dari Expo Push Service)
  const registerToken = async () => {
    setRegistering(true);
    const result = await registerForPushNotificationsAsync();
    setRegistering(false);
    if (result.ok) {
      setPushToken(result.token);
      if (!result.synced) Alert.alert("Token belum terkirim ke server", "Token didapat, tapi belum tersimpan di server. Coba lagi saat terhubung internet.");
    }
    else Alert.alert("Token push belum didapat", result.message);
  };

  const copyToken = async () => {
    if (!pushToken) return;
    await Clipboard.setStringAsync(pushToken);
    Alert.alert("Tersalin", "Tempel token ini di expo.dev/notifications untuk mengirim push ke HP ini.");
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Notifikasi</Text>
      {allowed === false ? (
        <Pressable onPress={() => { void Linking.openSettings(); }} style={[styles.notice, { backgroundColor: colors.brandTertiary }]}>
          <Ionicons name="notifications-off-outline" size={20} color={colors.onBrandTertiary} />
          <Text style={[styles.noticeText, { color: colors.onBrandTertiary }]}>Izin notifikasi mati. Ketuk untuk membuka Pengaturan.</Text>
        </Pressable>
      ) : null}
      {ROWS.map((row) => (
        <View key={row.key}>
          <View style={styles.row}>
            <Ionicons name={row.icon} size={22} color={colors.brandSecondary} />
            <View style={styles.copy}><Text style={styles.title}>{row.title}</Text><Text style={styles.sub}>{row.sub}</Text></View>
            <Switch value={notifPrefs[row.key]} onValueChange={(value) => void toggle(row.key, value)} trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }} thumbColor="#FFFFFF" />
          </View>
          {row.key === "dinner" && notifPrefs.dinner ? (
            <View style={styles.chips}>
              {DINNER_HOUR_OPTIONS.map((hour) => {
                const active = notifPrefs.dinnerHour === hour;
                return (
                  <Pressable key={hour} onPress={() => updateNotifPrefs({ dinnerHour: hour })} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.chip, { backgroundColor: active ? colors.brandPrimary : colors.surfaceSecondary, borderColor: active ? colors.brandPrimary : colors.border }]}>
                    <Text style={[styles.chipText, { color: active ? colors.onBrandPrimary : colors.onSurface }]}>{String(hour).padStart(2, "0")}.00</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ))}

      <Text style={[styles.heading, { marginTop: 22 }]}>Token push perangkat</Text>
      <Text style={styles.sub}>Alamat unik HP ini di Expo Push Service. Dipakai server untuk mengirim notifikasi jarak jauh, yang saat diketuk membuka layar sesuai data "route".</Text>
      {pushToken ? (
        <Pressable onPress={() => void copyToken()} style={[styles.notice, { marginTop: 10 }]}>
          <Ionicons name="copy-outline" size={20} color={colors.brandSecondary} />
          <Text selectable style={styles.noticeText}>{pushToken}</Text>
        </Pressable>
      ) : null}
      <Pressable disabled={registering} onPress={() => void registerToken()} style={({ pressed }) => [styles.test, { borderColor: colors.brandPrimary }, (pressed || registering) && { opacity: 0.6 }]}>
        <Ionicons name="key-outline" size={19} color={colors.brandPrimary} />
        <Text style={[styles.testText, { color: colors.brandPrimary }]}>{registering ? "Mendaftarkan..." : pushToken ? "Daftar ulang token" : "Daftarkan token push"}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: { marginTop: 26 },
  heading: { color: colors.onSurface, fontSize: 18, fontWeight: "900", marginBottom: 8 },
  row: { minHeight: 64, borderBottomWidth: 1, borderBottomColor: colors.divider, flexDirection: "row", alignItems: "center", gap: 13 },
  copy: { flex: 1 },
  title: { color: colors.onSurface, fontSize: 14, fontWeight: "800" },
  sub: { color: colors.muted, fontSize: 12, marginTop: 3 },
  chips: { flexDirection: "row", gap: 8, paddingVertical: 12, paddingLeft: 35 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 13, fontWeight: "800" },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, borderRadius: 14, backgroundColor: colors.surfaceSecondary, marginBottom: 6 },
  noticeText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
  test: { minHeight: 46, borderRadius: 23, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16 },
  testText: { fontSize: 14, fontWeight: "800" },
}));
