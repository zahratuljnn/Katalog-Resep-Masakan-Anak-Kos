import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useMealicious } from "@/src/app-state";
import { cancelCookTimer, scheduleCookTimer } from "@/src/notifications";
import { playTimerAlarm, prepareTimerAlerts, releaseTimerAlarm, stopTimerAlarm } from "@/src/timer-alerts";
import { makeStyles, useTheme } from "@/src/theme";

export default function CookMode() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  const { recipes } = useMealicious();
  const recipe = useMemo(() => recipes.find((item) => item.id === id), [recipes, id]);
  const [step, setStep] = useState(0);
  const [seconds, setSeconds] = useState(60);
  useEffect(() => { const timer = setInterval(() => setSeconds((value) => value > 0 ? value - 1 : 0), 1000); return () => clearInterval(timer); }, []);
  // Bunyi alarm (expo-audio) saat waktu habis; berhenti saat Ulangi/Lanjut ditekan atau layar ditutup.
  useEffect(() => { void prepareTimerAlerts(); return () => { stopTimerAlarm(); releaseTimerAlarm(); }; }, []);
  useEffect(() => { if (seconds === 0) playTimerAlarm(true); }, [seconds]);
  if (!recipe) return null;
  const resetTimer = () => {
     stopTimerAlarm(); 
     setSeconds(60); 
     void cancelCookTimer(); };
     
  const next = () => { if (step < recipe.steps.length - 1) { setStep((value) => value + 1); resetTimer(); } else { void cancelCookTimer(); router.back(); } };
  const notify = async () => {
    if (seconds <= 0) { Alert.alert("Timer sudah selesai", "Tekan Ulangi dulu kalau mau pasang pengingat lagi."); return; }
    const result = await scheduleCookTimer(recipe.id, recipe.title, seconds);
    if (result === "ok") Alert.alert("Pengingat dipasang", `Kamu akan diingatkan saat timer habis (${seconds} detik lagi), walau aplikasi ditutup.`);
    else if (result === "unavailable") Alert.alert("Notifikasi belum tersedia", "Notifikasi lokal tidak jalan di Expo Go Android. Coba di iPhone atau pakai development build.");
    else Alert.alert("Pengingat gagal dipasang", "Pastikan izin notifikasi untuk Mealicious aktif di Pengaturan HP.");
  };
  return <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 18 }]}><View style={styles.top}><Pressable onPress={() => router.back()} style={styles.topButton}><Ionicons name="close" size={23} color={colors.onSurface} /></Pressable><View style={styles.topCenter}><Text style={styles.topLabel}>MODE MASAK</Text><Text style={styles.topTitle}>{recipe.title}</Text></View><Pressable onPress={() => void notify()} style={styles.topButton}><Ionicons name="notifications-outline" size={22} color={colors.brandPrimary} /></Pressable></View><View style={styles.progressTrack}><View style={[styles.progress, { backgroundColor: colors.brandPrimary, width: `${((step + 1) / recipe.steps.length) * 100}%` }]} /></View><View style={styles.content}><Text style={[styles.stepLabel, { color: colors.brandSecondary }]}>LANGKAH {step + 1} DARI {recipe.steps.length}</Text><Text style={styles.stepTitle}>{recipe.steps[step]}</Text><View style={[styles.timer, { backgroundColor: colors.brandTertiary }]}><Ionicons name="timer-outline" size={30} color={colors.brandPrimary} /><Text style={[styles.timerText, { color: colors.brandPrimary }]}>{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</Text><Text style={styles.timerHint}>timer langkah</Text><Pressable onPress={resetTimer} style={styles.reset}><Text style={[styles.resetText, { color: colors.brandPrimary }]}>Ulangi</Text></Pressable></View><View style={styles.tip}><Ionicons name="hand-left-outline" size={22} color={colors.brandSecondary} /><Text style={styles.tipText}>Tarik napas, nikmati prosesnya. Masak santai saja.</Text></View></View><View style={styles.bottom}><Pressable disabled={step === 0} onPress={() => { setStep((value) => Math.max(0, value - 1)); resetTimer(); }} style={[styles.secondary, { borderColor: step === 0 ? colors.divider : colors.border }]}><Ionicons name="arrow-back" size={19} color={step === 0 ? colors.muted : colors.onSurface} /><Text style={[styles.secondaryText, { color: step === 0 ? colors.muted : colors.onSurface }]}>Kembali</Text></Pressable><Pressable onPress={next} style={[styles.next, { backgroundColor: colors.brandPrimary }]}><Text style={[styles.nextText, { color: colors.onBrandPrimary }]}>{step === recipe.steps.length - 1 ? "Selesai" : "Lanjut"}</Text><Ionicons name="arrow-forward" size={19} color={colors.onBrandPrimary} /></Pressable></View></View>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({ root: { flex: 1, paddingHorizontal: 20 }, top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, topButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center" }, topCenter: { alignItems: "center", flex: 1 }, topLabel: { color: colors.brandSecondary, fontSize: 10, fontWeight: "900", letterSpacing: 1 }, topTitle: { color: colors.onSurface, fontSize: 13, fontWeight: "800", marginTop: 4, maxWidth: 190 }, progressTrack: { height: 7, borderRadius: 4, backgroundColor: colors.surfaceTertiary, overflow: "hidden", marginTop: 25 }, progress: { height: 7, borderRadius: 4 }, content: { flex: 1, justifyContent: "center" }, stepLabel: { fontSize: 12, fontWeight: "900", letterSpacing: 1 }, stepTitle: { color: colors.onSurface, fontSize: 30, lineHeight: 38, fontWeight: "900", marginTop: 12 }, timer: { borderRadius: 22, padding: 20, alignItems: "center", marginTop: 32 }, timerText: { fontSize: 48, fontWeight: "900", marginTop: 3 }, timerHint: { color: colors.muted, fontSize: 12, marginTop: 2 }, reset: { minHeight: 36, justifyContent: "center", paddingHorizontal: 12, marginTop: 5 }, resetText: { fontSize: 12, fontWeight: "800" }, tip: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 25 }, tipText: { color: colors.muted, fontSize: 13, flex: 1 }, bottom: { flexDirection: "row", gap: 10 }, secondary: { minHeight: 52, borderWidth: 1, borderRadius: 26, flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 }, secondaryText: { fontSize: 14, fontWeight: "800" }, next: { minHeight: 52, borderRadius: 26, flex: 1.25, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 }, nextText: { fontSize: 14, fontWeight: "900" } }));