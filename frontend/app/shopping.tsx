import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useMealicious } from "@/src/app-state";
import { EmptyState, Header, OfflineBanner, Screen } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";

export default function Shopping() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const { shopping, addShopping, toggleShopping, deleteShopping, offline } = useMealicious();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("1");
  const submit = async () => { if (!name.trim()) return; await addShopping(name.trim(), amount.trim() || "1"); setName(""); };
  return <Screen><OfflineBanner offline={offline} /><Header eyebrow="Biar nggak lupa" title="Daftar belanja" action="Selesai" onAction={() => router.back()} /><View style={styles.form}><View style={styles.formRow}><TextInput value={name} onChangeText={setName} placeholder="Tambah item belanja" placeholderTextColor={colors.muted} style={styles.input} /><TextInput value={amount} onChangeText={setAmount} placeholder="Qty" placeholderTextColor={colors.muted} style={styles.amount} /><Pressable onPress={() => void submit()} style={[styles.add, { backgroundColor: colors.brandPrimary }]}><Ionicons name="add" size={23} color={colors.onBrandPrimary} /></Pressable></View></View>{shopping.length ? shopping.map((item) => <View key={item.id} style={styles.item}><Pressable onPress={() => void toggleShopping(item.id)} hitSlop={6}><Ionicons name={item.checked ? "checkbox" : "square-outline"} size={23} color={item.checked ? colors.brandSecondary : colors.muted} /></Pressable><View style={styles.itemCopy}><Text style={[styles.itemName, item.checked && styles.done]}>{item.name}</Text><Text style={styles.itemMeta}>{item.amount}</Text></View><Pressable onPress={() => void deleteShopping(item.id)} hitSlop={8}><Ionicons name="trash-outline" size={19} color={colors.error} /></Pressable></View>) : <EmptyState icon="cart-outline" title="Daftar belanja kosong" text="Tambahkan bahan yang belum ada di pantry atau dari detail resep." />}</Screen>;
}

const useStyles = makeStyles((colors) => StyleSheet.create({ form: { backgroundColor: colors.surfaceSecondary, borderRadius: 20, padding: 13, borderWidth: 1, borderColor: colors.border }, formRow: { flexDirection: "row", gap: 8, alignItems: "center" }, input: { flex: 1, backgroundColor: colors.surface, borderRadius: 13, borderWidth: 1, borderColor: colors.border, minHeight: 48, paddingHorizontal: 12, color: colors.onSurface, fontSize: 13 }, amount: { width: 57, backgroundColor: colors.surface, borderRadius: 13, borderWidth: 1, borderColor: colors.border, minHeight: 48, paddingHorizontal: 10, color: colors.onSurface, fontSize: 13, textAlign: "center" }, add: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" }, item: { minHeight: 64, borderBottomWidth: 1, borderBottomColor: colors.divider, flexDirection: "row", alignItems: "center", gap: 12 }, itemCopy: { flex: 1 }, itemName: { color: colors.onSurface, fontSize: 14, fontWeight: "800" }, itemMeta: { color: colors.muted, fontSize: 12, marginTop: 3 }, done: { textDecorationLine: "line-through", color: colors.muted } }));