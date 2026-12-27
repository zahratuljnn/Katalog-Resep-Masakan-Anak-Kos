import { Stack } from "expo-router";
import { useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
} from "react-native";

import { supabase } from "../lib/supabase";

const notify = (title: string, message: string) => {
  if (Platform.OS === "web") {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

export default function notesForm() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const handleSend = async () => {
    if (submitting.current) return;

    const text = message.trim();
    if (text === "") {
      notify("Gagal", "Pesan tidak boleh kosong.");
      return;
    }

    submitting.current = true;
    setLoading(true);

    try {
      const { error } = await supabase.from("notes").insert({ message: text });

      if (error) {
        notify("Gagal", error.message);
        return;
      }

      notify("Berhasil", "pesan kamu sudah terkirim. Terima kasih!");
      setMessage("");
    } catch (e) {
      notify("Gagal", String(e));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={local.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Screen options={{ headerShown: true, title: "Kirim Pesan" }} />

      <Text style={local.label}>Pesan</Text>
      <TextInput
        style={local.input}
        placeholder="Tulis pesan kamu di sini..."
        value={message}
        onChangeText={setMessage}
        multiline
        editable={!loading}
      />

      <Pressable
        style={[local.button, loading && local.buttonDisabled]}
        onPress={handleSend}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={local.buttonText}>Kirim</Text>
        )}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const local = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff7ed", padding: 16 },
  label: { fontSize: 14, fontWeight: "600", color: "#9a3412", marginBottom: 6 },
  input: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#fdba74",
    borderRadius: 10,
    padding: 12,
    minHeight: 120,
    textAlignVertical: "top",
    color: "#1c1917",
  },
  button: {
    backgroundColor: "#ea580c",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 16,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#ffffff", fontWeight: "bold" },
});
