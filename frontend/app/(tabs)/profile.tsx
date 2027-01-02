import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import React, { useState } from "react";
import { useRouter } from "expo-router";

import { useMealicious } from "@/src/app-state";
import { useAuth } from "@/src/auth";
import { NotificationSettings } from "@/src/components/notification-settings";
import { Header, OfflineBanner, Screen, SectionTitle } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";
import { findNearbyStores, NearbyStore } from "@/src/stores";

export default function ProfileTab() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { pantry, shopping, offline, refresh } = useMealicious();
  const { user, logout } = useAuth();
  const initial = (user?.name || "M").trim().charAt(0).toUpperCase() || "M";
  const confirmLogout = () => Alert.alert("Siap lepas celemekmu?", "Kamu akan keluar dari akun ini. Data tetap tersimpan dan siap dilanjut saat kamu masuk lagi.", [{ text: "Batal", style: "cancel" }, { text: "Keluar", style: "destructive", onPress: () => { void logout(); } }]);
  const [stores, setStores] = useState<NearbyStore[]>([]);
  const [searched, setSearched] = useState(false);
  const [locating, setLocating] = useState(false);
  const findStores = async () => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") { Alert.alert("Izin lokasi dibutuhkan", "Izinkan akses lokasi untuk Mealicious di Pengaturan HP, lalu coba lagi."); return; }
      let position: Location.LocationObject | null = null;
      try {
        position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      } catch {
        position = await Location.getLastKnownPositionAsync(); // cadangan: posisi terakhir yang diketahui HP
      }
      if (!position) { Alert.alert("Lokasi belum terbaca", "HP belum mendapat posisi GPS. Pindah ke tempat terbuka dan coba lagi."); return; }
      try {
        setStores(await findNearbyStores(position.coords.latitude, position.coords.longitude));
        setSearched(true);
      } catch (error) {
        Alert.alert("Daftar toko belum bisa dimuat", `Lokasimu sudah terbaca, tapi ${error instanceof Error ? error.message : "pengambilan data toko gagal"}. Coba lagi sebentar.`);
      }
    } catch (error) {
      Alert.alert("Lokasi belum tersedia", error instanceof Error ? error.message : "Pastikan GPS aktif.");
    } finally {
      setLocating(false);
    }
  };
  return <Screen><OfflineBanner offline={offline} />
  <Header eyebrow="Ruang personal" title="Profil" action="Muat ulang" onAction={() => 
  void refresh()} /><View style={styles.profileCard}>
    <View style={[styles.avatar, { backgroundColor: colors.brandPrimary }]}>
      <Text style={[styles.avatarText, { color: colors.onBrandPrimary }]}>{initial}</Text>
      </View><View style={styles.profileText}><Text style={styles.profileName}>{user?.name ?? "Pemasak solo"}</Text>
      <Text style={styles.profileSub}>{user?.email ?? ""}</Text>
      </View><Ionicons name="leaf-outline" size={23} color={colors.brandSecondary} />
      </View><SectionTitle title="Ruang masak" />
      <Pressable onPress={() =>
         router.push("/pantry")} 
         style={({ pressed }) => 
         [styles.menu, pressed && styles.pressed]}>
         <Ionicons name="basket-outline" size={22} color={colors.brandSecondary} /><View style={styles.menuCopy}>
         <Text style={styles.menuTitle}>Pantry dapur</Text><Text style={styles.menuSub}>{pantry.length} bahan tersimpan</Text>
         </View><Ionicons name="chevron-forward" size={19} color={colors.muted} /></Pressable><Pressable onPress={() => router.push("/shopping")} style={({ pressed }) => [styles.menu, pressed && styles.pressed]}><Ionicons name="cart-outline" size={22} color={colors.brandSecondary} /><View style={styles.menuCopy}><Text style={styles.menuTitle}>Daftar belanja</Text><Text style={styles.menuSub}>{shopping.filter((item) => !item.checked).length} item belum dibeli</Text></View><Ionicons name="chevron-forward" size={19} color={colors.muted} /></Pressable><Pressable onPress={() => router.push("/collections")} style={({ pressed }) => [styles.menu, pressed && styles.pressed]}><Ionicons name="albums-outline" size={22} color={colors.brandSecondary} /><View style={styles.menuCopy}><Text style={styles.menuTitle}>Koleksi resep</Text><Text style={styles.menuSub}>Pilihan sesuai mood dan budget</Text></View><Ionicons name="chevron-forward" size={19} color={colors.muted} /></Pressable><SectionTitle title="Cari toko terdekat" /><Pressable onPress={() => void findStores()} style={[styles.storeButton, { backgroundColor: colors.brandSecondary }]}><Ionicons name="location-outline" size={20} color={colors.onBrandSecondary} /><Text style={[styles.storeButtonText, { color: colors.onBrandSecondary }]}>{locating ? "Mencari lokasi..." : "Gunakan lokasiku"}</Text></Pressable>{stores.map((store) => <View style={styles.storeRow} key={store.id}><View style={[styles.storeIcon, { backgroundColor: colors.brandTertiary }]}><Ionicons name="storefront-outline" size={18} color={colors.brandPrimary} /></View><View style={styles.menuCopy}><Text style={styles.menuTitle}>{store.name}</Text><Text style={styles.menuSub}>{store.type} · {store.distance}</Text></View><Pressable onPress={() => { void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${store.lat},${store.lng}`); }} accessibilityLabel={`Petunjuk arah ke ${store.name}`}><Ionicons name="navigate-outline" size={22} color={colors.brandSecondary} /></Pressable></View>)}{searched && !locating && stores.length === 0 ? <Text style={styles.menuSub}>Tidak ada toko bahan makanan terdaftar dalam radius 2 km dari lokasimu.</Text> : null}<NotificationSettings /><Pressable onPress={confirmLogout} accessibilityRole="button" style={({ pressed }) => [styles.logout, pressed && styles.pressed]}><Ionicons name="log-out-outline" size={20} color={colors.error} /><Text style={[styles.logoutText, { color: colors.error }]}>Keluar</Text></Pressable></Screen>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({ profileCard: { borderRadius: 22, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, padding: 16, flexDirection: "row", alignItems: "center" }, avatar: { width: 52, height: 52, borderRadius: 26, justifyContent: "center", alignItems: "center" }, avatarText: { fontSize: 24, fontWeight: "900" }, profileText: { flex: 1, marginHorizontal: 13 }, profileName: { color: colors.onSurface, fontSize: 17, fontWeight: "800" }, profileSub: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 4 }, menu: { minHeight: 64, borderBottomWidth: 1, borderBottomColor: colors.divider, flexDirection: "row", alignItems: "center", gap: 13 }, menuCopy: { flex: 1 }, menuTitle: { color: colors.onSurface, fontSize: 14, fontWeight: "800" }, menuSub: { color: colors.muted, fontSize: 12, marginTop: 3 }, storeButton: { minHeight: 48, borderRadius: 24, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, storeButtonText: { fontSize: 14, fontWeight: "800" }, storeRow: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.divider }, storeIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginRight: 11 }, contacts: { flexDirection: "row", gap: 8 }, contact: { flex: 1, minHeight: 72, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 5 }, contactText: { fontSize: 12, fontWeight: "800" }, reminder: { textAlign: "center", fontSize: 12, marginTop: 28 }, logout: { minHeight: 50, borderRadius: 25, borderWidth: 1, borderColor: colors.error, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18 }, logoutText: { fontSize: 14, fontWeight: "800" }, pressed: { opacity: 0.75 } }));