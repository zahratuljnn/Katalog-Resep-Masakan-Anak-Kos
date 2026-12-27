import { useRouter } from "expo-router";
import React from "react";
import { Text } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, OfflineBanner, RecipeCard, Screen } from "@/src/components/ui";
import { useTheme } from "@/src/theme";

export default function FavoritesTab() {
  const router = useRouter();
  const { favorites, offline } = useMealicious();
  const { colors } = useTheme();
  return <Screen><OfflineBanner offline={offline} /><Header eyebrow="Menu andalanmu" title="Favorit" />{favorites.length ? <><Text style={{ color: colors.muted, fontSize: 13, marginBottom: 15 }}>{favorites.length} resep tersimpan untuk nanti.</Text>{favorites.map((recipe) => <RecipeCard recipe={recipe} key={recipe.id} />)}</> : <EmptyState icon="heart-outline" title="Belum ada resep favorit" text="Ketuk ikon hati pada resep yang bikin kamu penasaran." action="Cari resep" onAction={() => router.push("/(tabs)/recipes")} />}</Screen>;
}