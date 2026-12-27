import { Ionicons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import type { TextInputInstance } from "react-native";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme } from "@/src/theme";

type Mode = "login" | "register";
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  const { login, register } = useAuth();

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const isLogin = mode === "login";

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword("");
    setConfirm("");
  };

  const validate = (): string | null => {
    if (!isLogin && name.trim().length < 2) {
      return "Nama minimal 2 karakter.";
    }

    if (!EMAIL_PATTERN.test(email.trim())) {
      return "Format email belum benar.";
    }

    if (isLogin) {
      return password ? null : "Kata sandi wajib diisi.";
    }

    if (password.length < 8) {
      return "Kata sandi minimal 8 karakter.";
    }

    if (password !== confirm) {
      return "Ulangi kata sandi harus sama.";
    }

    return null;
  };

  const submit = async () => {
    if (busy) return;

    const problem = validate();

    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setBusy(true);

    try {
      if (isLogin) {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }

      // Setelah berhasil, penjaga rute di _layout otomatis memindahkan ke Beranda.
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Terjadi kesalahan. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  };

  const soon = (label: string) =>
    Alert.alert(
      label,
      "Fitur ini segera hadir. Untuk sekarang, masuk dengan email dan kata sandi.",
    );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.surface }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 28,
            paddingBottom: insets.bottom + 28,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logo}>
          <Ionicons
            name="restaurant"
            size={30}
            color={colors.onBrandPrimary}
          />
        </View>

        <View style={styles.chip}>
          <Ionicons name="leaf" size={12} color={colors.brandSecondary} />
          <Text style={styles.chipText}>MASAK ANAK KOS & SOLO</Text>
        </View>

        <Text style={styles.title}>Selamat datang, Chef!</Text>

        <Text style={styles.subtitle}>
          Teman dapur santaimu yang bebas stres siap untuk masakan hari ini.
        </Text>

        <View style={styles.card}>
          <View style={styles.tabs}>
            {(["login", "register"] as Mode[]).map((item) => {
              const selected = mode === item;

              return (
                <Pressable
                  key={item}
                  onPress={() => switchMode(item)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[
                    styles.tab,
                    selected && styles.tabSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: selected
                          ? colors.brandPrimary
                          : colors.muted,
                      },
                    ]}
                  >
                    {item === "login" ? "Masuk" : "Daftar"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!isLogin ? (
            <View style={styles.field}>
              <Text style={styles.label}>Nama</Text>

              <View style={styles.inputWrap}>
                <Ionicons
                  name="person-outline"
                  size={19}
                  color={colors.onSurface}
                />

                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Rizky Anakkos"
                  placeholderTextColor={colors.border}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  style={styles.input}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Alamat Email</Text>
              <Text style={styles.hint}>Kampus atau pribadi</Text>
            </View>

            <View style={styles.inputWrap}>
              <Ionicons
                name="mail-outline"
                size={19}
                color={colors.onSurface}
              />

              <TextInput
                ref={emailRef}
                value={email}
                onChangeText={setEmail}
                placeholder="rizky.anakkos@kampus.ac.id"
                placeholderTextColor={colors.border}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Kata Sandi</Text>
              <Text style={styles.hint}>
                {isLogin ? "" : "Minimal 8 karakter"}
              </Text>
            </View>

            <View style={styles.inputWrap}>
              <Ionicons
                name="lock-closed-outline"
                size={19}
                color={colors.onSurface}
              />

              <TextInput
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.border}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={
                  isLogin ? "current-password" : "new-password"
                }
                textContentType={
                  isLogin ? "password" : "newPassword"
                }
                returnKeyType={isLogin ? "done" : "next"}
                onSubmitEditing={() =>
                  isLogin
                    ? void submit()
                    : confirmRef.current?.focus()
                }
                style={styles.input}
              />

              <Pressable
                onPress={() =>
                  setShowPassword((value) => !value)
                }
                hitSlop={10}
                accessibilityLabel={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
              >
                <Ionicons
                  name={
                    showPassword
                      ? "eye-off-outline"
                      : "eye-outline"
                  }
                  size={20}
                  color={colors.onSurface}
                />
              </Pressable>
            </View>
          </View>

          {!isLogin ? (
            <View style={styles.field}>
              <Text style={styles.label}>Ulangi Kata Sandi</Text>

              <View style={styles.inputWrap}>
                <Ionicons
                  name="lock-closed-outline"
                  size={19}
                  color={colors.onSurface}
                />

                <TextInput
                  ref={confirmRef}
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="••••••••"
                  placeholderTextColor={colors.border}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={() => void submit()}
                  style={styles.input}
                />
              </View>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Ionicons
                name="alert-circle-outline"
                size={17}
                color={colors.error}
              />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void submit()}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.submit,
              (pressed || busy) && styles.pressed,
            ]}
          >
            {busy ? (
              <ActivityIndicator color={colors.onBrandPrimary} />
            ) : (
              <>
                <Text style={styles.submitText}>
                  {isLogin ? "Masuk" : "Buat Akun"}
                </Text>

                <Ionicons
                  name="arrow-forward"
                  size={18}
                  color={colors.onBrandPrimary}
                />
              </>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>ATAU LANJUT DENGAN</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialGrid}>
            {(
              [
                ["logo-google", "Google"],
                ["logo-apple", "Apple"],
                ["mail-outline", "Link Ajaib"],
                ["finger-print", "Biometrik"],
              ] as const
            ).map(([icon, label]) => (
              <Pressable
                key={label}
                onPress={() => soon(label)}
                style={({ pressed }) => [
                  styles.social,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={icon}
                  size={19}
                  color={colors.onSurface}
                />
                <Text style={styles.socialText}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            {isLogin
              ? "Belum punya akun? "
              : "Sudah punya akun? "}
          </Text>

          <Pressable
            onPress={() =>
              switchMode(isLogin ? "register" : "login")
            }
            hitSlop={8}
          >
            <Text style={styles.footerLink}>
              {isLogin ? "Buat Akun" : "Masuk"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    content: {
      alignItems: "center",
      paddingHorizontal: 20,
      gap: 12,
    },
    logo: {
      width: 60,
      height: 60,
      borderRadius: 18,
      backgroundColor: colors.brandPrimary,
      alignItems: "center",
      justifyContent: "center",
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: colors.surfaceSecondary,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 6,
    },
    chipText: {
      color: colors.brandSecondary,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.5,
    },
    title: {
      color: colors.onSurface,
      fontSize: 28,
      fontWeight: "900",
      textAlign: "center",
      letterSpacing: -0.5,
    },
    subtitle: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
      maxWidth: 320,
    },
    card: {
      width: "100%",
      maxWidth: 440,
      backgroundColor: colors.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 14,
      marginTop: 6,
    },
    tabs: {
      flexDirection: "row",
      backgroundColor: colors.surfaceSecondary,
      borderRadius: 14,
      padding: 4,
    },
    tab: {
      flex: 1,
      minHeight: 40,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    tabSelected: {
      backgroundColor: colors.card,
    },
    tabText: {
      fontSize: 14,
      fontWeight: "800",
    },
    field: {
      gap: 6,
    },
    labelRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    label: {
      color: colors.onSurface,
      fontSize: 12,
      fontWeight: "800",
    },
    hint: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: "600",
    },
    inputWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 50,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: 12,
    },
    input: {
      flex: 1,
      color: colors.onSurface,
      fontSize: 14,
      paddingVertical: 10,
    },
    errorBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.brandPrimaryContainer,
      borderRadius: 12,
      padding: 11,
    },
    errorText: {
      flex: 1,
      color: colors.error,
      fontSize: 12,
      fontWeight: "700",
      lineHeight: 17,
    },
    submit: {
      minHeight: 52,
      borderRadius: 14,
      backgroundColor: colors.brandPrimary,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    submitText: {
      color: colors.onBrandPrimary,
      fontSize: 15,
      fontWeight: "900",
    },
    pressed: {
      opacity: 0.75,
    },
    dividerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.divider,
    },
    dividerText: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.4,
    },
    socialGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    social: {
      flexBasis: "47%",
      flexGrow: 1,
      minHeight: 46,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    socialText: {
      color: colors.onSurface,
      fontSize: 12,
      fontWeight: "700",
    },
    footer: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 6,
    },
    footerText: {
      color: colors.muted,
      fontSize: 14,
    },
    footerLink: {
      color: colors.brandPrimary,
      fontSize: 14,
      fontWeight: "800",
    },
  }),
);
