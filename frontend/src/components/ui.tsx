import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Recipe } from "@/src/api";
import { getRecipeImage } from "@/src/recipe-images";
import { useMealicious } from "@/src/app-state";
import { makeStyles, useTheme } from "@/src/theme";

export const formatPrice = (value: number) => `Rp${(value / 1000).toFixed(0)} Rb`;

export function Screen({ children, scroll = true, refreshing = false }: { children: React.ReactNode; scroll?: boolean; refreshing?: boolean }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  const { refresh, loading } = useMealicious();
  const content = <View style={[styles.content, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 28 }]}>{children}</View>;
  if (!scroll) return <View style={styles.root}>{content}</View>;
  return <ScrollView style={styles.root} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} tintColor={colors.brandPrimary} colors={[colors.brandPrimary]} />}>{refreshing ? <ActivityIndicator color={colors.brandPrimary} /> : content}</ScrollView>;
}

export function OfflineBanner({ offline }: { offline: boolean }) {
  const { colors } = useTheme();
  if (!offline) return null;
  return <View style={[stylesStatic.offline, { backgroundColor: colors.brandTertiary }]}><Ionicons name="cloud-offline-outline" size={17} color={colors.onBrandTertiary} /><Text style={[stylesStatic.offlineText, { color: colors.onBrandTertiary }]}>Mode offline · data terakhir tetap aman</Text></View>;
}

export function Header({ eyebrow, title, action, onAction }: { eyebrow?: string; title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return <View style={styles.header}><View style={styles.headerText}>{eyebrow ? <Text style={[styles.eyebrow, { color: colors.brandSecondary }]}>{eyebrow}</Text> : null}<Text style={styles.title}>{title}</Text></View>{action && onAction ? <Pressable onPress={onAction} style={({ pressed }) => [styles.headerAction, pressed && styles.pressed]}><Text style={[styles.headerActionText, { color: colors.brandPrimary }]}>{action}</Text></Pressable> : null}</View>;
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return <View style={styles.sectionTitle}><Text style={styles.sectionText}>{title}</Text>{action && onAction ? <Pressable onPress={onAction} hitSlop={8}><Text style={[styles.more, { color: colors.brandPrimary }]}>{action}</Text></Pressable> : null}</View>;
}

export function RecipeCard({ recipe, compact = false }: { recipe: Recipe; compact?: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { favorites, toggleFavorite } = useMealicious();
  const liked = favorites.some((item) => item.id === recipe.id);
  return <Pressable onPress={() => router.push(`/recipe/${recipe.id}`)} style={({ pressed }) => [styles.recipeCard, compact && styles.compactCard, pressed && styles.pressed]}><View style={[styles.recipeArt, compact && styles.compactArt, { backgroundColor: colors.brandTertiary }]}><Image
  source={getRecipeImage(recipe.id)}
  style={{
    width: "100%",
    height: "100%",
  }}
  resizeMode="contain"
/><View style={styles.artDot} /></View><View style={styles.recipeInfo}><View style={styles.recipeMeta}><Text style={[styles.category, { color: colors.brandSecondary }]}>{recipe.category}</Text><Text style={[styles.rating, { color: colors.brandPrimary }]}><Ionicons name="star" size={12} color={colors.brandPrimary} /> {recipe.rating}</Text></View><Text style={styles.recipeTitle} numberOfLines={2}>{recipe.title}</Text><Text style={styles.recipeSubtitle} numberOfLines={1}>{recipe.subtitle}</Text><View style={styles.recipeBottom}><Text style={styles.detail}><Ionicons name="time-outline" size={14} color={colors.muted} /> {recipe.time_minutes} mnt</Text><Text style={[styles.price, { color: colors.brandPrimary }]}>{formatPrice(recipe.price)}</Text></View></View><Pressable accessibilityLabel={liked ? "Hapus dari favorit" : "Tambah ke favorit"} onPress={(event) => { event.stopPropagation(); void toggleFavorite(recipe); }} hitSlop={8} style={styles.favoriteButton}><Ionicons name={liked ? "heart" : "heart-outline"} size={21} color={liked ? colors.brandPrimary : colors.muted} /></Pressable></Pressable>;
}


export function LoadingState() {
  const { colors } = useTheme();
  return <View style={stylesStatic.loading}><ActivityIndicator size="large" color={colors.brandPrimary} /><Text style={[stylesStatic.loadingText, { color: colors.muted }]}>Menyiapkan yang enak-enak...</Text></View>;
}

export function EmptyState({ icon = "basket-outline", title, text, action, onAction }: { icon?: keyof typeof Ionicons.glyphMap; title: string; text: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return <View style={stylesStatic.empty}><View style={[stylesStatic.emptyIcon, { backgroundColor: colors.brandTertiary }]}><Ionicons name={icon} size={32} color={colors.brandPrimary} /></View><Text style={[stylesStatic.emptyTitle, { color: colors.onSurface }]}>{title}</Text><Text style={[stylesStatic.emptyText, { color: colors.muted }]}>{text}</Text>{action && onAction ? <Pressable onPress={onAction} style={[stylesStatic.emptyButton, { backgroundColor: colors.brandPrimary }]}><Text style={[stylesStatic.emptyButtonText, { color: colors.onBrandPrimary }]}>{action}</Text></Pressable> : null}</View>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface }, scroll: { flexGrow: 1 }, content: { paddingHorizontal: 20 }, header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 22 }, headerText: { flex: 1 }, eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 }, title: { color: colors.onSurface, fontSize: 30, fontWeight: "800", letterSpacing: -0.7 }, headerAction: { minHeight: 44, justifyContent: "center", paddingLeft: 12 }, headerActionText: { fontSize: 14, fontWeight: "700" }, sectionTitle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 26, marginBottom: 13 }, sectionText: { color: colors.onSurface, fontSize: 19, fontWeight: "800" }, more: { fontSize: 13, fontWeight: "700" }, recipeCard: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 10, flexDirection: "row", minHeight: 118, marginBottom: 12, position: "relative" }, compactCard: { width: 260, marginRight: 12, marginBottom: 0, minHeight: 124 }, recipeArt: { width: 98, height: 98, borderRadius: 16, alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }, compactArt: { width: 105, height: 104 }, artDot: { width: 52, height: 20, borderRadius: 50, position: "absolute", bottom: 18, right: -14, backgroundColor: colors.brandSecondary, opacity: 0.18 }, recipeInfo: { flex: 1, paddingLeft: 12, paddingRight: 24, justifyContent: "center" }, recipeMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }, category: { fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 }, rating: { fontSize: 12, fontWeight: "700" }, recipeTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "800", lineHeight: 21 }, recipeSubtitle: { color: colors.muted, fontSize: 12, marginTop: 3 }, recipeBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }, detail: { color: colors.muted, fontSize: 12 }, price: { fontSize: 12, fontWeight: "800" }, favoriteButton: { position: "absolute", top: 13, right: 13, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }, pressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
}));

const stylesStatic = StyleSheet.create({ offline: { borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 13, paddingVertical: 10, marginBottom: 14 }, offlineText: { fontSize: 12, fontWeight: "700", flex: 1 }, loading: { alignItems: "center", justifyContent: "center", minHeight: 300, gap: 12 }, loadingText: { fontSize: 14 }, empty: { alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingVertical: 50 }, emptyIcon: { width: 74, height: 74, borderRadius: 37, alignItems: "center", justifyContent: "center", marginBottom: 18 }, emptyTitle: { fontSize: 20, fontWeight: "800", textAlign: "center" }, emptyText: { fontSize: 14, lineHeight: 22, textAlign: "center", marginTop: 8 }, emptyButton: { minHeight: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, marginTop: 22 }, emptyButtonText: { fontSize: 14, fontWeight: "800" } });