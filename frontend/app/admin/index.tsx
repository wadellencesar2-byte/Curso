import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, RefreshControl } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth/AuthContext";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";
import { thumbUri } from "@/src/components/CourseCard";

export default function AdminHome() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const data = await apiFetch("/api/courses?limit=200", { auth: false });
    setCourses(data.courses);
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]));

  if (!user?.is_admin) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>Acesso restrito a administradores.</Text>
        <Pressable onPress={() => router.back()} style={styles.linkBtn}>
          <Text style={styles.linkText}>Voltar</Text>
        </Pressable>
      </View>
    );
  }

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  return (
    <View style={styles.root} testID="admin-home">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable onPress={() => router.back()} testID="admin-back-btn">
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Painel Admin</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}
        refreshControl={<RefreshControl tintColor={colors.brandPrimary} refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={styles.subtitle}>Gerencie seus cursos e vídeos</Text>

        <Pressable
          onPress={() => router.push("/admin/coupons" as any)}
          style={styles.couponsLink}
          testID="admin-open-coupons"
        >
          <View style={styles.couponsIcon}>
            <Ionicons name="pricetag" size={20} color={colors.brandSecondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.couponsTitle}>Cupons de Desconto</Text>
            <Text style={styles.couponsSub}>Criar cupons com % e validade</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.onSurfaceSecondary} />
        </Pressable>

        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xl }} />
        ) : courses.length === 0 ? (
          <Text style={styles.empty}>Ainda não há cursos criados.</Text>
        ) : (
          courses.map((c) => (
            <Pressable
              key={c.course_id}
              onPress={() => router.push(`/admin/course/${c.course_id}` as any)}
              style={styles.card}
              testID={`admin-course-${c.course_id}`}
            >
              <Image source={{ uri: thumbUri(c) }} style={styles.thumb} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={2}>{c.title}</Text>
                <Text style={styles.cardMeta}>{c.lessons_count} aulas · {c.students} alunos</Text>
                <View style={styles.editRow}>
                  <Text style={styles.editText}>Editar</Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.brandPrimary} />
                </View>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      <Pressable
        onPress={() => router.push("/admin/new" as any)}
        style={[styles.fab, { bottom: insets.bottom + spacing.lg }]}
        testID="admin-new-course-fab"
      >
        <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
        <Text style={styles.fabText}>Novo curso</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: spacing.md },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  title: { color: colors.onSurface, fontSize: 20, fontWeight: "800" },
  subtitle: { color: colors.onSurfaceSecondary, marginBottom: spacing.lg },
  card: { flexDirection: "row", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md },
  thumb: { width: 90, height: 80, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  cardTitle: { color: colors.onSurface, fontWeight: "700", fontSize: 15 },
  cardMeta: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 4 },
  editRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: spacing.sm },
  editText: { color: colors.brandPrimary, fontSize: 12, fontWeight: "700" },
  fab: { position: "absolute", right: spacing.xl, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.brandPrimary, paddingHorizontal: spacing.lg, paddingVertical: 14, borderRadius: radius.pill },
  fabText: { color: colors.onBrandPrimary, fontWeight: "800" },
  couponsLink: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.border },
  couponsIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  couponsTitle: { color: colors.onSurface, fontWeight: "700", fontSize: 15 },
  couponsSub: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  body: { color: colors.onSurface, fontSize: 15 },
  linkBtn: { padding: spacing.md },
  linkText: { color: colors.brandPrimary, fontWeight: "700" },
  empty: { color: colors.onSurfaceSecondary, textAlign: "center", marginTop: spacing.xl },
});
