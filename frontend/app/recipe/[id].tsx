import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, Screen } from "@/src/components/ui";
import { formatPrice } from "@/src/components/ui";
import { getRecipeImage } from "@/src/recipe-images";
import { makeStyles, useTheme } from "@/src/theme";

export default function RecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { recipes, favorites, toggleFavorite } = useMealicious();
  const recipe = useMemo(() => recipes.find((item) => item.id === id), [recipes, id]);

  if (!recipe) {
    return (
      <Screen>
        <Header title="Detail resep" action="Kembali" onAction={() => router.back()} />
        <EmptyState icon="restaurant-outline" title="Resep tidak ditemukan" text="Coba kembali ke katalog resep dan pilih menu lainnya." action="Lihat resep" onAction={() => router.replace("/(tabs)/recipes")} />
      </Screen>
    );
  }

  const liked = favorites.some((item) => item.id === recipe.id);
  return (
    <Screen>
      <Header eyebrow={recipe.category} title={recipe.title} action="Kembali" onAction={() => router.back()} />
      <View style={[styles.hero, { backgroundColor: colors.brandTertiary }]}>
        <Image
  source={getRecipeImage(recipe.id)}
  style={{
    width: "100%",
    height: "100%",
  }}
  resizeMode="contain"
/>
        <Text style={styles.heroSubtitle}>{recipe.subtitle}</Text>
      </View>
      <View style={styles.stats}>
        <View style={styles.stat}><Ionicons name="time-outline" size={19} color={colors.brandSecondary} /><Text style={styles.statValue}>{recipe.time_minutes} menit</Text><Text style={styles.statLabel}>Waktu</Text></View>
        <View style={styles.stat}><Ionicons name="wallet-outline" size={19} color={colors.brandSecondary} /><Text style={styles.statValue}>{formatPrice(recipe.price)}</Text><Text style={styles.statLabel}>Per porsi</Text></View>
        <View style={styles.stat}><Ionicons name="star" size={19} color={colors.warning} /><Text style={styles.statValue}>{recipe.rating.toFixed(1)}</Text><Text style={styles.statLabel}>Rating</Text></View>
      </View>
      <View style={styles.actionRow}>
        <Pressable onPress={() => void toggleFavorite(recipe)} style={[styles.secondaryButton, { borderColor: colors.border }]}>
          <Ionicons name={liked ? "heart" : "heart-outline"} size={19} color={colors.brandPrimary} />
          <Text style={[styles.secondaryText, { color: colors.brandPrimary }]}>{liked ? "Favorit" : "Simpan"}</Text>
        </Pressable>
        <Pressable onPress={() => router.push(`/cook/${recipe.id}`)} style={[styles.primaryButton, { backgroundColor: colors.brandPrimary }]}>
          <Ionicons name="play" size={18} color={colors.onBrandPrimary} />
          <Text style={[styles.primaryText, { color: colors.onBrandPrimary }]}>Mulai memasak</Text>
        </Pressable>
      </View>
      <Text style={styles.sectionTitle}>Bahan-bahan</Text>
      {recipe.ingredients.map((ingredient, index) => (
        <View key={`${ingredient.name}-${index}`} style={[styles.ingredient, { borderBottomColor: colors.divider }]}>
          <View style={[styles.bullet, {
             backgroundColor: colors.brandTertiary }]}>
              <Ionicons name="checkmark" size={14} color={colors.brandPrimary} /></View>
          <Text style={styles.ingredientName}>{ingredient.name}</Text>
          <Text style={styles.ingredientAmount}>{ingredient.amount}</Text>
        </View>
      ))}
      <Text style={styles.sectionTitle}>Cara memasak</Text>
      {recipe.steps.map((step, index) => (
        <View key={`${index}-${step}`} style={styles.step}>
          <View style={[styles.stepNumber, { backgroundColor: colors.brandPrimary }]}><Text style={[styles.stepNumberText, { color: colors.onBrandPrimary }]}>{index + 1}</Text></View>
          <Text style={styles.stepText}>{step}</Text>
        </View>
      ))}
      <View style={[styles.tip, { backgroundColor: colors.surfaceSecondary }]}>
        <Ionicons name="bulb-outline" size={21} color={colors.brandSecondary} />
        <View style={styles.tipCopy}><Text style={styles.tipTitle}>Tips dari Mealicious</Text><Text style={styles.tipText}>{recipe.tip}</Text></View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  hero: {
  height: 300,
  borderRadius: 24,
  alignItems: "center",
  justifyContent: "flex-end",
  padding: 16,
  overflow: "hidden",
  position: "relative"
},
  heroSubtitle: { color: "#FFFFFF", backgroundColor: "rgba(0,0,0,0.48)", fontSize: 14, fontWeight: "700", marginTop: 12, textAlign: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, overflow: "hidden" },
  stats: { flexDirection: "row", justifyContent: "space-around", paddingVertical: 20, marginTop: 10 },
  stat: { alignItems: "center", gap: 4 },
  statValue: { color: colors.onSurface, fontSize: 13, fontWeight: "800" },
  statLabel: { color: colors.muted, fontSize: 11 },
  actionRow: { flexDirection: "row", gap: 10 },
  secondaryButton: { flex: 1, minHeight: 50, borderWidth: 1, borderRadius: 25, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  secondaryText: { fontSize: 13, fontWeight: "800" },
  primaryButton: { flex: 1.5, minHeight: 50, borderRadius: 25, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  primaryText: { fontSize: 13, fontWeight: "800" },
  sectionTitle: { color: colors.onSurface, fontSize: 19, fontWeight: "900", marginTop: 27, marginBottom: 12 },
  ingredient: { flexDirection: "row", alignItems: "center", minHeight: 48, borderBottomWidth: 1, gap: 10 },
  bullet: { width: 25, height: 25, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  ingredientName: { color: colors.onSurface, fontSize: 14, fontWeight: "600", flex: 1 },
  ingredientAmount: { color: colors.muted, fontSize: 13 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 16 },
  stepNumber: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stepNumberText: { fontSize: 13, fontWeight: "900" },
  stepText: { color: colors.onSurface, fontSize: 14, lineHeight: 22, flex: 1, paddingTop: 2 },
  tip: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 15, borderRadius: 17, marginTop: 10, marginBottom: 10 },
  tipCopy: { flex: 1 },
  tipTitle: { color: colors.onSurface, fontSize: 13, fontWeight: "900", marginBottom: 4 },
  tipText: { color: colors.muted, fontSize: 13, lineHeight: 20 },
}));
