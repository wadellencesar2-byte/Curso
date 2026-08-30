import React from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator, TextInput, ScrollView, Platform, KeyboardAvoidingView } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, radius, spacing } from "@/src/theme";

type Mode = "login" | "register";

export default function Login() {
  const { signIn, signUp } = useAuth();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = React.useState<Mode>("login");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password.trim()) { setError("Informe email e senha"); return; }
    if (mode === "register" && !name.trim()) { setError("Informe seu nome"); return; }
    if (password.length < 6) { setError("A senha deve ter pelo menos 6 caracteres"); return; }
    setBusy(true);
    try {
      if (mode === "login") await signIn(email, password);
      else await signUp(email, password, name);
    } catch (e: any) {
      const detail = e?.data?.detail;
      if (detail === "email_already_registered") setError("Email já cadastrado");
      else if (detail === "invalid_credentials") setError("Email ou senha incorretos");
      else setError(e?.message || "Erro ao autenticar");
    } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root} testID="login-screen">
      <Image
        style={StyleSheet.absoluteFill}
        source={{ uri: "https://images.unsplash.com/photo-1614741118887-7a4ee193a5fa?w=1200" }}
        contentFit="cover"
        transition={300}
      />
      <LinearGradient
        colors={["rgba(13,13,18,0.2)", "rgba(13,13,18,0.85)", "#0D0D12"]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end",
          paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl,
          paddingHorizontal: spacing.xl }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Ionicons name="school" size={24} color={colors.brandPrimary} />
          </View>
          <Text style={styles.brandText} testID="brand-text">Lumina Learn</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Text style={styles.headline} testID="login-headline">
          Aprenda com{"\n"}os melhores.
        </Text>
        <Text style={styles.subheadline}>
          Cursos em vídeo de programação, design, marketing e muito mais.
        </Text>

        <View style={styles.tabs}>
          <Pressable onPress={() => setMode("login")} style={[styles.tab, mode === "login" && styles.tabActive]} testID="tab-login">
            <Text style={[styles.tabText, mode === "login" && styles.tabTextActive]}>Entrar</Text>
          </Pressable>
          <Pressable onPress={() => setMode("register")} style={[styles.tab, mode === "register" && styles.tabActive]} testID="tab-register">
            <Text style={[styles.tabText, mode === "register" && styles.tabTextActive]}>Criar conta</Text>
          </Pressable>
        </View>

        {mode === "register" ? (
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Seu nome"
            placeholderTextColor={colors.onSurfaceSecondary}
            style={styles.input}
            testID="input-name"
          />
        ) : null}
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor={colors.onSurfaceSecondary}
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          testID="input-email"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Senha (mín. 6 caracteres)"
          placeholderTextColor={colors.onSurfaceSecondary}
          style={styles.input}
          secureTextEntry
          testID="input-password"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          onPress={submit}
          disabled={busy}
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
          testID="submit-btn"
        >
          {busy ? <ActivityIndicator color="#FFF" /> : (
            <Text style={styles.primaryBtnText}>{mode === "login" ? "Entrar" : "Criar conta"}</Text>
          )}
        </Pressable>

        <Text style={styles.legal}>
          {mode === "login" ? "Primeiro cadastro vira admin automaticamente." : "Ao continuar você concorda com os termos."}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  brandRow: { position: "absolute", top: 0, left: spacing.xl, right: spacing.xl, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: Platform.OS === "web" ? spacing.xl : spacing.xxl },
  logo: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: "rgba(255,107,53,0.12)", alignItems: "center", justifyContent: "center" },
  brandText: { color: colors.onSurface, fontSize: 20, fontWeight: "700", letterSpacing: 0.3 },
  headline: { color: colors.onSurface, fontSize: 34, fontWeight: "800", lineHeight: 40, marginBottom: spacing.sm },
  subheadline: { color: colors.onSurfaceSecondary, fontSize: 15, lineHeight: 22, marginBottom: spacing.xl },
  tabs: { flexDirection: "row", backgroundColor: "rgba(26,26,36,0.7)", borderRadius: radius.pill, padding: 4, marginBottom: spacing.md },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: radius.pill },
  tabActive: { backgroundColor: colors.brandPrimary },
  tabText: { color: colors.onSurfaceSecondary, fontWeight: "700" },
  tabTextActive: { color: "#FFF" },
  input: { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 14, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, fontSize: 15 },
  primaryBtn: { backgroundColor: colors.brandPrimary, paddingVertical: 16, borderRadius: radius.pill, alignItems: "center", marginTop: spacing.md },
  primaryBtnText: { color: "#FFF", fontWeight: "800", fontSize: 16 },
  error: { color: colors.error, marginTop: spacing.xs, fontSize: 13 },
  legal: { color: colors.onSurfaceSecondary, fontSize: 12, textAlign: "center", marginTop: spacing.md },
});
