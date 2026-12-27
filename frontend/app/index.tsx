import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/src/auth";
import { useTheme } from "@/src/theme";

export default function Splash() {
  const { colors } = useTheme();
  const { status } = useAuth();
  const [ready, setReady] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    const timer = setTimeout(() => setReady(true), 950);
    return () => clearTimeout(timer);
  }, [opacity]);
  if (ready && status !== "loading") return <Redirect href={status === "signedIn" ? "/(tabs)" : "/login"} />;
  return <View style={[styles.container, { backgroundColor: colors.surface }]}><Animated.View style={{ opacity, alignItems: "center" }}><View style={[styles.logo, { backgroundColor: colors.brandPrimary }]}><Ionicons name="restaurant" size={42} color={colors.onBrandPrimary} /></View><Text style={[styles.name, { color: colors.onSurface }]}>Mealicious</Text><Text style={[styles.tagline, { color: colors.brandSecondary }]}>Makan enak, hati senang</Text><View style={styles.dots}><View style={[styles.dot, { backgroundColor: colors.brandPrimary }]} /><View style={[styles.dot, { backgroundColor: colors.brandSecondary }]} /><View style={[styles.dot, { backgroundColor: colors.brandTertiary }]} /></View></Animated.View></View>;
}

const styles = StyleSheet.create({ container: { flex: 1, alignItems: "center", justifyContent: "center" }, logo: { width: 92, height: 92, borderRadius: 30, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-5deg" }] }, name: { fontSize: 34, fontWeight: "900", marginTop: 20, letterSpacing: -1 }, tagline: { fontSize: 15, fontWeight: "700", marginTop: 7 }, dots: { flexDirection: "row", gap: 6, marginTop: 26 }, dot: { width: 7, height: 7, borderRadius: 4 } });