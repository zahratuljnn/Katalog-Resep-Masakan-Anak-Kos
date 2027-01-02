import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, OfflineBanner, Screen } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";

export default function Pantry() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { pantry, addPantry, deletePantry, offline } = useMealicious();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1 porsi");
  const [expires, setExpires] = useState("Tidak dicatat");
  const submit = async () => { if (!name.trim()) return; 
    await addPantry({ name: name.trim(), quantity: quantity.trim() || "1 porsi", 
      expires_at: expires.trim() || "Tidak dicatat", category: "Lainnya" 
    }); 
      setName(""); };
  return <Screen><OfflineBanner offline={offline} />
  <Header eyebrow="Stok dapur" title="Pantry" action="Selesai" onAction={() =>
     router.back()} />
     <View style={styles.form}>
      <Text style={styles.formTitle}>Tambah bahan</Text><TextInput value={name} onChangeText={setName} placeholder="Contoh: telur, nasi, cabai" placeholderTextColor={colors.muted} style={styles.input} /><View style={styles.row}><TextInput value={quantity} onChangeText={setQuantity} placeholder="Jumlah" placeholderTextColor={colors.muted} style={[styles.input, styles.half]} /><TextInput value={expires} onChangeText={setExpires} placeholder="Kedaluwarsa" placeholderTextColor={colors.muted} style={[styles.input, styles.half]} /></View>
  <Pressable onPress={() => void submit()} style={[styles.addButton, { backgroundColor: colors.brandPrimary }]}><Ionicons name="add" size={20} color={colors.onBrandPrimary} />
   <Text style={[styles.addButtonText, { color: colors.onBrandPrimary }]}>Simpan bahan</Text>
  </Pressable>
  </View><Text style={styles.count}>{pantry.length} bahan di dapur</Text>{pantry.length ? pantry.map((item) => <View key={item.id} style={styles.item}><View style={[styles.itemIcon, { backgroundColor: colors.brandTertiary }]}><Ionicons name="nutrition-outline" size={21} color={colors.brandPrimary} /></View><View style={styles.itemCopy}><Text style={styles.itemName}>{item.name}</Text><Text style={styles.itemMeta}>{item.quantity} · exp {item.expires_at}</Text></View><Pressable onPress={() => void deletePantry(item.id)} hitSlop={8} style={styles.delete}><Ionicons name="trash-outline" size={19} color={colors.error} /></Pressable></View>) : <EmptyState icon="basket-outline" title="Pantry kamu kosong" text="Tambahkan bahan makanan yang kamu punya supaya rekomendasi makin pas." />}</Screen>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({ form: { backgroundColor: colors.surfaceSecondary, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border }, formTitle: { color: colors.onSurface, fontSize: 16, fontWeight: "900", marginBottom: 11 }, input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, minHeight: 48, paddingHorizontal: 13, color: colors.onSurface, fontSize: 13, flex: 1 }, row: { flexDirection: "row", gap: 8, marginTop: 9 }, half: { minWidth: 0 }, addButton: { minHeight: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7, marginTop: 11 }, addButtonText: { fontSize: 14, fontWeight: "900" }, count: { color: colors.muted, fontSize: 13, fontWeight: "700", marginTop: 24, marginBottom: 9 }, item: { minHeight: 67, borderBottomWidth: 1, borderBottomColor: colors.divider, flexDirection: "row", alignItems: "center" }, itemIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", marginRight: 11 }, itemCopy: { flex: 1 }, itemName: { color: colors.onSurface, fontSize: 14, fontWeight: "800" }, itemMeta: { color: colors.muted, fontSize: 12, marginTop: 4 }, delete: { width: 44, height: 44, alignItems: "center", justifyContent: "center" } }));