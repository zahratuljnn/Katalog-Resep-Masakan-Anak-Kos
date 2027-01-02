import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { useAuth } from "@/src/auth";
import { EmptyState, Header, OfflineBanner, RecipeCard, Screen, SectionTitle } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";

export default function HomeTab() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { home, pantry, randomRecipe, clearRandomRecipe, offline, loading } = useMealicious();
  const { user } = useAuth();
  const greeting = `Halo, ${(user?.name || "Chef").trim().split(/\s+/)[0]} 👋`;
  if (loading && !home) return <Screen><Header eyebrow="Teman masak solo" title={greeting} /><View style={styles.loading}><Text style={styles.loadingTitle}>Menyiapkan yang enak-enak...</Text></View></Screen>;
  if (!home) return <Screen><OfflineBanner offline={offline} /><EmptyState icon="cloud-offline-outline" title="Belum bisa memuat menu" text="Coba cek koneksi kamu, lalu tarik layar untuk mencoba lagi." /></Screen>;
  return <Screen><OfflineBanner offline={offline} /><Header eyebrow="Teman masak solo" title={greeting} action="Profil" onAction={() => router.push("/(tabs)/profile")} /><View style={styles.hero}><View style={styles.heroText}><Text style={[styles.heroEyebrow, { color: colors.brandSecondary }]}>STOK DAPUR HARI INI</Text><Text style={[styles.heroTitle, { color: colors.onBrandSecondaryContainer }]}>{pantry.length ? `${pantry.length} bahan siap jadi menu` : "Dapurmu siap dimulai"}</Text><Text style={[styles.heroCopy, { color: colors.onBrandSecondaryContainer }]}>{pantry.length ? "Tinggal pilih resep yang paling cocok." : "Tambahkan bahan yang kamu punya, yuk."}</Text><Pressable onPress={() => router.push("/pantry")} style={({ pressed }) => [styles.heroButton, { backgroundColor: colors.brandSecondary }, pressed && styles.pressed]}><Text style={[styles.heroButtonText, { color: colors.onBrandSecondary }]}>{pantry.length ? "Kelola pantry" : "Isi pantry"}</Text><Ionicons name="arrow-forward" size={17} color={colors.onBrandSecondary} /></Pressable></View><View style={styles.heroIcon}><Ionicons name="basket" size={40} color={colors.brandSecondary} /></View></View><SectionTitle title="Makan malam cepat" action="Lihat semua" onAction={() => router.push("/(tabs)/recipes")} /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>{home.quick_recipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} compact />)}</ScrollView><SectionTitle title="Pilihan buat kamu" /><RecipeCard recipe={home.best_match} /><View style={[styles.tipCard, { backgroundColor: colors.brandPrimaryContainer }]}><View style={[styles.tipIcon, { backgroundColor: colors.card }]}><Ionicons name="bulb-outline" size={22} color={colors.brandPrimary} /></View><View style={styles.tipText}><Text style={[styles.tipLabel, { color: colors.brandPrimary }]}>TIP HARI INI</Text><Text style={[styles.tipCopy, { color: colors.onBrandPrimaryContainer }]}>{home.tip}</Text></View></View>{randomRecipe ? <Pressable onPress={clearRandomRecipe} style={styles.shakeCard}><Ionicons name="sparkles" size={22} color={colors.brandPrimary} /><View style={styles.shakeText}><Text style={styles.shakeTitle}>Resep hasil kocokan</Text><Text style={styles.shakeRecipe}>{randomRecipe.title}</Text><Text style={styles.shakeHint}>Ketuk untuk menutup · buka resepnya dari Jelajah</Text></View></Pressable> : null}</Screen>;
}

const useStyles = makeStyles((colors) => 
  StyleSheet.create({ loading: {
     paddingVertical: 160, alignItems: "center" }, 
     loadingTitle: { color: colors.muted, fontSize: 15 }, 
     hero: { backgroundColor: colors.brandSecondaryContainer, 
      borderRadius: 24, 
      padding: 21, 
      flexDirection: "row", 
      minHeight: 190, overflow: "hidden" }, 
      heroText: { flex: 1 }, 
      heroEyebrow: { 
        fontSize: 11, letterSpacing: 1, fontWeight: "800", opacity: 0.82 }, 
        heroTitle: { fontSize: 24, fontWeight: "900", lineHeight: 29, marginTop: 8, maxWidth: 230 }, 
        heroCopy: { fontSize: 13, lineHeight: 19, marginTop: 8, opacity: 0.9, maxWidth: 230 }, 
        heroButton: { 
          minHeight: 44, 
          alignSelf: "flex-start", 
          borderRadius: 22, 
          paddingHorizontal: 14, 
          marginTop: 16, flexDirection: "row", alignItems: "center", gap: 7 }, heroButtonText: { fontSize: 13, fontWeight: "800" }, heroIcon: { width: 78, height: 78, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, alignSelf: "center", marginLeft: 7 }, horizontal: { paddingBottom: 3 }, tipCard: { borderRadius: 20, padding: 18, flexDirection: "row", alignItems: "center", marginTop: 12 }, tipIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" }, tipText: { flex: 1, marginLeft: 13 }, tipLabel: { fontSize: 11, fontWeight: "900", letterSpacing: 1 }, tipCopy: { fontSize: 13, lineHeight: 19, marginTop: 4, fontWeight: "600" }, shakeCard: { backgroundColor: colors.brandTertiary, borderRadius: 18, padding: 16, marginTop: 15, flexDirection: "row", gap: 12, alignItems: "center" }, shakeText: { flex: 1 }, shakeTitle: { color: colors.brandPrimary, fontSize: 11, fontWeight: "900", textTransform: "uppercase" }, shakeRecipe: { color: colors.onSurface, fontSize: 16, fontWeight: "800", marginTop: 3 }, shakeHint: { color: colors.muted, fontSize: 11, marginTop: 4 }, pressed: { opacity: 0.8 } }));
