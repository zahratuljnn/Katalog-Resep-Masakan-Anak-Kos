import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, OfflineBanner, RecipeCard, Screen, SectionTitle } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";

export default function ExploreTab() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { recipes, pantry, offline } = useMealicious();
  const pantryNames = useMemo(() => pantry.map((item) => item.name.toLowerCase()), [pantry]);
  const matches = useMemo(() => recipes.map((recipe) => 
    ({ recipe, count: recipe.ingredients.filter((item) => 
      pantryNames.includes(item.name.toLowerCase())).length })).sort((a, b) => 
        b.count / b.recipe.ingredients.length - a.count / a.recipe.ingredients.length), [recipes, pantryNames]);

  return <Screen><OfflineBanner offline={offline} /><Header eyebrow="Masak dari yang ada" title="Jelajah menu" /><View style={styles.intro}><View style={[styles.introIcon, { backgroundColor: colors.brandTertiary }]}><Ionicons name="sparkles" size={23} color={colors.brandPrimary} /></View><View style={styles.introText}><Text style={styles.introTitle}>Cocokkan isi pantry</Text><Text style={styles.introCopy}>Kami hitung menu yang paling mungkin kamu masak sekarang.</Text></View></View><SectionTitle title="Bahan di pantry" action="Kelola" onAction={() => router.push("/pantry")} />{pantry.length ? <View style={styles.chips}>{pantry.map((item) => <View key={item.id} style={[styles.chip, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name="checkmark-circle" size={15} color={colors.brandSecondary} /><Text style={styles.chipText}>{item.name}</Text></View>)}</View> : <EmptyState icon="basket-outline" title="Pantry masih kosong" text="Tambahkan bahan supaya persentase kecocokanmu makin pintar." action="Tambah bahan" onAction={() => router.push("/pantry")} />}<SectionTitle title="Paling cocok buatmu" />{matches.slice(0, 6).map(({ recipe, count }) => <View key={recipe.id}><View style={styles.matchLine}><View style={styles.matchCopy}><Text style={styles.matchTitle}>{count ? `${count} dari ${recipe.ingredients.length} bahan tersedia` : "Belum ada bahan yang cocok"}</Text><View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}><View style={[styles.progressFill, { backgroundColor: colors.brandSecondary, width: `${Math.max(5, Math.round((count / recipe.ingredients.length) * 100))}%` }]} /></View></View><Text style={[styles.percent, { color: colors.brandSecondary }]}>{Math.round((count / recipe.ingredients.length) * 100)}%</Text></View><RecipeCard recipe={recipe} /></View>)}</Screen>;
}

const useStyles = makeStyles((colors) => 
  StyleSheet.create({ 
    intro: { backgroundColor: colors.surfaceSecondary, 
      borderRadius: 20, borderWidth: 1, 
      borderColor: colors.border, 
      padding: 16, flexDirection: "row", 
      alignItems: "center" }, 
      introIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }, introText: { flex: 1, marginLeft: 12 }, introTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "800" }, introCopy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 }, chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, chip: { borderRadius: 18, paddingVertical: 9, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6 }, chipText: { color: colors.onSurfaceSecondary, fontSize: 12, fontWeight: "700" }, matchLine: { flexDirection: "row", alignItems: "center", marginBottom: 8 }, matchCopy: { flex: 1 }, matchTitle: { color: colors.muted, fontSize: 12, fontWeight: "700", marginBottom: 5 }, progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" }, progressFill: { height: 6, borderRadius: 3 }, percent: { fontSize: 17, fontWeight: "900", marginLeft: 12 } }));