import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, RecipeCard, Screen } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";

const collectionNames = ["Satu Wajan", "3 Bahan", "Budget < Rp10 Rb", "Camilan Malam"];

export default function Collections() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { recipes } = useMealicious();
  const [selected, setSelected] = useState(collectionNames[0]);
  const list = useMemo(() => recipes.filter((recipe) => recipe.collection.includes(selected)), [recipes, selected]);
  return <Screen><Header eyebrow="Pilih sesuai suasana" title="Koleksi resep" action="Kembali" onAction={() => router.back()} /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.collections}>{collectionNames.map((name, index) => <Pressable key={name} onPress={() => setSelected(name)} style={[styles.collection, { backgroundColor: selected === name ? colors.brandPrimary : colors.surfaceSecondary }]}><Ionicons name={index === 0 ? "flame-outline" : index === 1 ? "layers-outline" : index === 2 ? "wallet-outline" : "moon-outline"} size={22} color={selected === name ? colors.onBrandPrimary : colors.brandPrimary} /><Text style={[styles.collectionText, { color: selected === name ? colors.onBrandPrimary : colors.onSurface }]}>{name}</Text></Pressable>)}</ScrollView><Text style={styles.result}>{list.length} resep di koleksi ini</Text>{list.length ? list.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} />) : <EmptyState title="Koleksi masih kosong" text="Coba koleksi lain untuk menemukan ide makan baru." />}</Screen>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({ collections: { gap: 10, paddingBottom: 18 }, collection: { width: 145, minHeight: 92, borderRadius: 18, padding: 13, justifyContent: "space-between" }, collectionText: { fontSize: 13, fontWeight: "900", lineHeight: 17 }, result: { color: colors.muted, fontSize: 13, fontWeight: "700", marginBottom: 13 } }));