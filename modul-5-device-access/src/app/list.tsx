import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { supabase } from "../lib/supabase";
import { notes } from "../types/test";

export default function notesList() {
  const [items, setItems] = useState<notes[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const { data, error } = await supabase
          .from("pesan")
          .select("id, message, createdAt:created_at")
          .order("created_at", { ascending: false })
          .overrideTypes<notes[], { merge: false }>();

        if (!active) return;
        if (error) {
          console.log("Gagal memuat pesan:", error.message);
          setItems([]);
        } else {
          setItems(data);
        }
      } catch (e) {
        console.log("Gagal memuat pesan:", e);
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={local.container}>
      <Stack.Screen options={{ headerShown: true, title: "Daftar Pesan" }} />

      {loading ? (
        <ActivityIndicator size="large" color="#ea580c" style={local.center} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={local.card}>
              <Text style={local.message}>{item.message}</Text>
              <Text style={local.date}>
                {new Date(item.createdAt).toLocaleString("id-ID")}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <Text style={local.empty}>Belum ada pesan</Text>
          }
          contentContainerStyle={
            items.length === 0 ? local.emptyWrap : undefined
          }
        />
      )}
    </View>
  );
}

const local = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff7ed", padding: 16 },
  center: { marginTop: 40 },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  message: { fontSize: 15, color: "#1c1917" },
  date: { fontSize: 12, color: "#78716c", marginTop: 6 },
  emptyWrap: { flexGrow: 1, justifyContent: "center" },
  empty: { textAlign: "center", color: "#78716c", fontSize: 15 },
});
