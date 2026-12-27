import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRootNavigationState, useRouter, useSegments } from "expo-router";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { MealiciousProvider } from "@/src/app-state";
import { AuthProvider, useAuth } from "@/src/auth";
import { ErrorBoundary } from "@/src/components/error-boundary";
import { NotificationRouter } from "@/src/notification-router";
import { queryClient } from "@/src/query-client";
import * as Device from "expo-device";
import Constants from "expo-constants";

import { api } from "@/src/api";
import { getNotifications, ensurePermission } from "@/src/notifications";
import { Platform, StyleSheet} from "react-native";
// Penjaga rute: belum masuk -> /login, sudah masuk -> beranda.
// Splash (index) mengatur pindahnya sendiri setelah animasi selesai.
function PushTokenRegistration() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== "signedIn") return;

    async function registerToken() {
      try {
        if (!Device.isDevice) return;

        const N = getNotifications();
        if (!N) return;

        const granted = await ensurePermission(true);
        if (!granted) return;

        const projectId =
          Constants.expoConfig?.extra?.eas?.projectId;

        if (!projectId) {
          console.warn("EAS projectId belum tersedia.");
          return;
        }

        const result = await N.getExpoPushTokenAsync({
          projectId,
        });

        await api.registerPushToken(
          result.data,
          Platform.OS === "ios" ? "ios" : "android"
        );

        console.log("Expo Push Token berhasil didaftarkan.");
      } catch (error) {
        console.warn("Pendaftaran push token gagal:", error);
      }
    }

    registerToken();
  }, [status]);

  return null;
}
function AuthGate() {
  const { status } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const navigationState = useRootNavigationState();
  const first = (segments as unknown as string[])[0];

  useEffect(() => {
    if (!navigationState?.key || status === "loading") return;
    const atLogin = first === "login";
    const atSplash = first === undefined || first === "index";
    if (status === "signedOut" && !atLogin && !atSplash) router.replace("/login");
    else if (status === "signedIn" && atLogin) router.replace("/(tabs)");
  }, [status, first, navigationState?.key, router]);

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  // One app level ErrorBoundary; a render crash shows a reload screen
  // instead of a blank app. GestureHandlerRootView must wrap the whole tree
  // or any gesture/swipe/drawer screen crashes in Expo Go.
  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <SafeAreaProvider>
              <AuthProvider>
                <MealiciousProvider>
                   <AuthGate />
                   <NotificationRouter />
                   <PushTokenRegistration />
                </MealiciousProvider>
              </AuthProvider>
            </SafeAreaProvider>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
