import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, AppState, Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { api } from "@/src/api";
import { useMealicious } from "@/src/app-state";
import { DINNER_HOUR_OPTIONS, ensurePermission, hasPermission, notificationsAvailable, NotificationPrefs, sendTestNotification } from "@/src/notifications";
import { registerPushToken, usePushState, type PushStatus } from "@/src/push";
import { makeStyles, useTheme } from "@/src/theme";

type ToggleKey = "dinner" | "expiry" | "halaman_baru";

const PUSH_STATUS: Record<PushStatus, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  idle: { icon: "information-circle-outline", label: "Belum didaftarkan" },
  registering: { icon: "hourglass-outline", label: "Mendaftarkan perangkat..." },
  registered: { icon: "checkmark-circle-outline", label: "Terdaftar di server" },
  unavailable: { icon: "information-circle-outline", label: "Tidak tersedia" },
  denied: { icon: "notifications-off-outline", label: "Izin notifikasi belum diberikan" },
  error: { icon: "alert-circle-outline", label: "Gagal mendaftar" },
};

const ROWS: Array<{ key: ToggleKey; icon: keyof typeof Ionicons.glyphMap; title: string; sub: string }> = [
  { key: "dinner", icon: "restaurant-outline", title: "Pengingat makan malam", sub: "Rekomendasi resep setiap hari" },
  { key: "expiry", icon: "alarm-outline", title: "Bahan hampir kedaluwarsa", sub: "H-1 dan hari-H pukul 09.00 (isi tanggal di Pantry)" },
  { key: "halaman_baru", icon: "cart-outline", title: "Daftar belanja", sub: "Pukul 16.00 kalau ada item belum dibeli" },
];

export function NotificationSettings() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { notifPrefs, updateNotifPrefs } = useMealicious();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const push = usePushState();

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

  const test = async () => {
    const result = await sendTestNotification();
    if (result === "ok") Alert.alert("Notifikasi uji coba dikirim", "Tunggu 3 detik. Biar pop up-nya terlihat, tutup aplikasi atau kunci layar dulu.");
    else { setAllowed(false); Alert.alert("Belum bisa mengirim", "Pastikan izin notifikasi untuk Mealicious aktif di Pengaturan HP."); }
  };

  const sendRemote = async () => {
    try {
      const result = await api.sendTestPush();
      if (result.accepted > 0) Alert.alert("Push dikirim dari server", "Notifikasinya masuk lewat internet beberapa detik lagi. Biar pop up-nya terlihat, tekan Home atau kunci layar sekarang.");
      else Alert.alert("Push ditolak", result.errors.join(", ") || "Coba daftarkan ulang perangkat.");
    } catch (error) {
      Alert.alert("Belum bisa mengirim push", error instanceof Error ? error.message : "Coba lagi sebentar.");
    }
  };

  const pushInfo = PUSH_STATUS[push.status];
  const received = push.lastReceived;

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
      <Pressable onPress={() => void test()} style={({ pressed }) => [styles.test, { borderColor: colors.brandPrimary }, pressed && { opacity: 0.75 }]}>
        <Ionicons name="notifications-outline" size={19} color={colors.brandPrimary} />
        <Text style={[styles.testText, { color: colors.brandPrimary }]}>Coba kirim notifikasi</Text>
      </Pressable>

      <View style={styles.pushBox}>
        <Text style={styles.pushTitle}>Push jarak jauh</Text>
        <View style={styles.pushStatusRow}>
          <Ionicons name={pushInfo.icon} size={19} color={push.status === "registered" ? colors.brandSecondary : colors.muted} />
          <Text style={styles.pushStatus}>{pushInfo.label}</Text>
        </View>
        {push.message ? <Text style={styles.noticeText}>{push.message}</Text> : null}
        {push.token ? (
          <>
            <Text selectable style={styles.token}>{push.token}</Text>
            <Text style={styles.noticeText}>Tahan token di atas untuk menyalinnya, lalu tempel di expo.dev/notifications untuk uji kirim dari luar HP.</Text>
          </>
        ) : null}
        {received ? (
          <Text style={styles.noticeText}>
            Terakhir diterima ({received.remote ? "push jarak jauh" : "notifikasi lokal"}): {received.title || "tanpa judul"}{received.body ? ` - ${received.body}` : ""}
          </Text>
        ) : null}
        <Pressable onPress={() => void registerPushToken(true)} disabled={push.status === "registering"} style={({ pressed }) => [styles.test, styles.pushButton, { borderColor: colors.brandPrimary }, (pressed || push.status === "registering") && { opacity: 0.6 }]}>
          <Ionicons name="refresh-outline" size={18} color={colors.brandPrimary} />
          <Text style={[styles.testText, { color: colors.brandPrimary }]}>Daftarkan ulang perangkat</Text>
        </Pressable>
        <Pressable onPress={() => void sendRemote()} disabled={push.status !== "registered"} style={({ pressed }) => [styles.test, styles.pushButton, { borderColor: colors.brandPrimary }, (pressed || push.status !== "registered") && { opacity: 0.5 }]}>
          <Ionicons name="cloud-upload-outline" size={18} color={colors.brandPrimary} />
          <Text style={[styles.testText, { color: colors.brandPrimary }]}>Kirim push uji dari server</Text>
        </Pressable>
      </View>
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
  pushBox: { marginTop: 22, padding: 14, borderRadius: 16, backgroundColor: colors.surfaceSecondary, gap: 8 },
  pushTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "900" },
  pushStatusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pushStatus: { flex: 1, color: colors.onSurface, fontSize: 13, fontWeight: "800" },
  token: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  pushButton: { marginTop: 4 },
}));
