import React from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Platform } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, spacing, radius } from "@/src/theme";

export default function Login() {
  const { signInGoogle, loading, user } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = React.useState(false);

  const onLogin = async () => {
    setBusy(true);
    try { await signInGoogle(); } finally { setBusy(false); }
  };

  return (
    <View style={styles.root} testID="login-screen">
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
      <View style={[styles.content, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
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
        <Text style={styles.subheadline} testID="login-subheadline">
          Cursos em vídeo de programação, design, marketing e muito mais.
        </Text>

        <Pressable
          onPress={onLogin}
          disabled={busy || loading}
          style={({ pressed }) => [styles.googleBtn, pressed && { opacity: 0.85 }]}
          testID="login-google-button"
        >
          {busy ? (
            <ActivityIndicator color="#111" />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color="#111" />
              <Text style={styles.googleBtnText}>Continuar com Google</Text>
            </>
          )}
        </Pressable>
        <Text style={styles.legal}>
          Ao continuar você concorda com os termos de uso.
        </Text>
        {user ? <Text style={styles.legal}>Sessão ativa: {user.email}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  content: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: "flex-end" },
  brandRow: { position: "absolute", top: 0, left: spacing.xl, right: spacing.xl, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: Platform.OS === "web" ? spacing.xl : spacing.xxl },
  logo: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: "rgba(255,107,53,0.12)", alignItems: "center", justifyContent: "center" },
  brandText: { color: colors.onSurface, fontSize: 20, fontWeight: "700", letterSpacing: 0.3 },
  headline: { color: colors.onSurface, fontSize: 40, fontWeight: "800", lineHeight: 46, marginBottom: spacing.md },
  subheadline: { color: colors.onSurfaceSecondary, fontSize: 16, lineHeight: 22, marginBottom: spacing.xl },
  googleBtn: { flexDirection: "row", gap: spacing.sm, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", paddingVertical: 16, borderRadius: radius.pill, marginBottom: spacing.md },
  googleBtnText: { color: "#111", fontWeight: "700", fontSize: 16 },
  legal: { color: colors.onSurfaceSecondary, fontSize: 12, textAlign: "center", marginTop: spacing.xs },
});
