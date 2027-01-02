import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, OfflineBanner, RecipeCard, Screen } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";

const categories = ["Semua", "Nasi", "Mie", "Telur", "Lauk", "Sayur", "Camilan", "Sarapan"];

export default function RecipesTab() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { recipes, offline } = useMealicious();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [quick, setQuick] = useState(false);
  const filtered = useMemo(() => recipes.filter((recipe) =>
     (!query || `${recipe.title} ${recipe.subtitle}`.toLowerCase().includes(query.toLowerCase())) &&
   (category === "Semua" || recipe.category === category) && 
   (!quick || recipe.time_minutes <= 15)), [recipes, query, category, quick]);
  return <Screen><OfflineBanner offline={offline} /><Header eyebrow="19 resep anak kos" title="Katalog resep" action="Koleksi" onAction={() => 
    router.push("/collections")} /><View style={[styles.search, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name="search-outline" size={20} color={colors.muted} /><TextInput value={query} onChangeText={setQuery} placeholder="Cari nasi, telur, mie..." placeholderTextColor={colors.muted} style={styles.searchInput} /></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.filter, { backgroundColor: category === item ? colors.brandPrimary : colors.surfaceSecondary, borderColor: category === item ? colors.brandPrimary : colors.border }]}><Text style={[styles.filterText, { color: category === item ? colors.onBrandPrimary : colors.onSurfaceSecondary }]}>{item}</Text></Pressable>)}<Pressable onPress={() => setQuick((value) => !value)} style={[styles.filter, { backgroundColor: quick ? colors.brandSecondary : colors.surfaceSecondary, borderColor: quick ? colors.brandSecondary : colors.border }]}><Text style={[styles.filterText, { color: quick ? colors.onBrandSecondary : colors.onSurfaceSecondary }]}>≤15 mnt</Text></Pressable></ScrollView><View style={styles.resultLine}><Text style={styles.resultText}>{filtered.length} menu ditemukan</Text><Ionicons name="options-outline" size={18} color={colors.muted} /></View>{filtered.length ? filtered.map((recipe) => <RecipeCard recipe={recipe} key={recipe.id} />) : <EmptyState icon="search-outline" title="Menu belum ketemu" text="Coba kata kunci atau filter lain, siapa tahu ada jodoh baru." action="Reset filter" onAction={() => { setQuery(""); setCategory("Semua"); setQuick(false); }} />}</Screen>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({ search: { borderRadius: 16, minHeight: 50, flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 10, borderWidth: 1, borderColor: colors.border }, searchInput: { flex: 1, color: colors.onSurface, fontSize: 14, minHeight: 48 }, filters: { gap: 8, paddingVertical: 14 }, filter: { minHeight: 38, borderRadius: 19, borderWidth: 1, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" }, filterText: { fontSize: 12, fontWeight: "800" }, resultLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }, resultText: { color: colors.muted, fontSize: 13, fontWeight: "700" } }));