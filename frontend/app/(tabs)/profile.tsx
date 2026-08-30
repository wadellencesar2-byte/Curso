import React from "react";
import { View, Text, StyleSheet, Pressable, ScrollView } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/auth/AuthContext";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";

export default function ProfileScreen() {
  const { user, logout, refresh } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const onPromote = async () => {
    try {
      await apiFetch("/api/admin/promote", { method: "POST" });
      await refresh();
    } catch (e: any) {
      console.warn(e?.message);
    }
  };

  return (
    <View style={styles.root} testID="profile-screen">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: 120, paddingHorizontal: spacing.xl }}>
        <Text style={styles.title}>Perfil</Text>

        <View style={styles.userCard}>
          {user?.picture ? (
            <Image source={{ uri: user.picture }} style={styles.avatar} contentFit="cover" />
          ) : (
            <View style={[styles.avatar, { backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }]}>
              <Ionicons name="person" size={30} color={colors.onSurfaceSecondary} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.name}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            {user?.is_admin ? (
              <View style={styles.adminBadge}>
                <Ionicons name="shield-checkmark" size={12} color={colors.onBrandPrimary} />
                <Text style={styles.adminBadgeText}>Admin</Text>
              </View>
            ) : null}
          </View>
        </View>

        {user?.is_admin ? (
          <Pressable
            onPress={() => router.push("/admin" as any)}
            style={styles.actionBtn}
            testID="open-admin-btn"
          >
            <View style={styles.actionIcon}><Ionicons name="settings" size={20} color={colors.brandPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Painel Admin</Text>
              <Text style={styles.actionSub}>Gerenciar cursos, aulas e uploads</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceSecondary} />
          </Pressable>
        ) : (
          <Pressable onPress={onPromote} style={styles.actionBtn} testID="promote-btn">
            <View style={styles.actionIcon}><Ionicons name="star" size={20} color={colors.brandPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Tornar-se admin</Text>
              <Text style={styles.actionSub}>Somente se ainda não houver admin</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceSecondary} />
          </Pressable>
        )}

        <Pressable onPress={() => router.push("/(tabs)/library" as any)} style={styles.actionBtn}>
          <View style={styles.actionIcon}><Ionicons name="library" size={20} color={colors.brandSecondary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>Meus Cursos</Text>
            <Text style={styles.actionSub}>Ver progresso e continuar assistindo</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceSecondary} />
        </Pressable>

        <Pressable onPress={logout} style={[styles.actionBtn, { marginTop: spacing.xl }]} testID="logout-btn">
          <View style={styles.actionIcon}><Ionicons name="log-out-outline" size={20} color={colors.error} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.actionTitle, { color: colors.error }]}>Sair</Text>
          </View>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  title: { color: colors.onSurface, fontSize: 26, fontWeight: "800", marginBottom: spacing.lg },
  userCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.lg, borderRadius: radius.lg, marginBottom: spacing.lg },
  avatar: { width: 60, height: 60, borderRadius: radius.pill },
  name: { color: colors.onSurface, fontSize: 17, fontWeight: "700" },
  email: { color: colors.onSurfaceSecondary, fontSize: 13, marginTop: 2 },
  adminBadge: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, alignSelf: "flex-start", backgroundColor: colors.brandPrimary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  adminBadgeText: { color: colors.onBrandPrimary, fontSize: 11, fontWeight: "700" },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.lg, borderRadius: radius.md, marginBottom: spacing.sm },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  actionTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "700" },
  actionSub: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
});
