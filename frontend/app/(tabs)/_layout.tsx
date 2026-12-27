import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform } from "react-native";

import { useTheme } from "@/src/theme";

export default function TabLayout() {
  const { colors } = useTheme();
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.brandPrimary, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontSize: 11, fontWeight: "700" }, tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.divider, ...(Platform.OS === "web" ? { height: 64 } : {}) }, tabBarItemStyle: { alignSelf: "center" } }}><Tabs.Screen name="index" options={{ title: "Beranda", tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" color={String(color)} size={size} /> }} /><Tabs.Screen name="explore" options={{ title: "Jelajah", tabBarIcon: ({ color, size }) => <Ionicons name="sparkles-outline" color={String(color)} size={size} /> }} /><Tabs.Screen name="recipes" options={{ title: "Resep", tabBarIcon: ({ color, size }) => <Ionicons name="book-outline" color={String(color)} size={size} /> }} /><Tabs.Screen name="favorites" options={{ title: "Favorit", tabBarIcon: ({ color, size }) => <Ionicons name="heart-outline" color={String(color)} size={size} /> }} /><Tabs.Screen name="profile" options={{ title: "Profil", tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" color={String(color)} size={size} /> }} /></Tabs>;
}