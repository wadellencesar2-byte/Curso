import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";
import { thumbUri } from "@/src/components/CourseCard";
import { openCertificate } from "@/src/utils/certificate";

type EnrolledItem = {
  enrollment_id: string;
  course_id: string;
  progress: number;
  completed_lessons: string[];
  course: any;
};

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [items, setItems] = useState<EnrolledItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const data = await apiFetch("/api/enrollments");
    setItems(data.enrollments);
  }, []);

  useEffect(() => {
    (async () => {
      try { await load(); } finally { setLoading(false); }
    })();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  return (
    <View style={styles.root} testID="library-screen">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: 120, paddingHorizontal: spacing.xl }}
        refreshControl={<RefreshControl tintColor={colors.brandPrimary} refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={styles.title}>Meus Cursos</Text>
        <Text style={styles.subtitle}>{items.length} curso{items.length === 1 ? "" : "s"} matriculado{items.length === 1 ? "" : "s"}</Text>

        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xl }} />
        ) : items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="rocket-outline" size={44} color={colors.brandPrimary} />
            <Text style={styles.emptyTitle}>Comece sua jornada</Text>
            <Text style={styles.emptyText}>Você ainda não se matriculou em nenhum curso. Explore o catálogo e comece agora!</Text>
            <Pressable
              testID="empty-browse-btn"
              style={styles.primaryBtn}
              onPress={() => router.push("/(tabs)/search" as any)}
            >
              <Text style={styles.primaryBtnText}>Explorar cursos</Text>
            </Pressable>
          </View>
        ) : (
          items.map((it) => {
            const pct = Math.round((it.progress || 0) * 100);
            const done = pct >= 100;
            return (
              <View key={it.enrollment_id} style={styles.card}>
                <Pressable
                  onPress={() => router.push(`/course/${it.course_id}` as any)}
                  style={{ flexDirection: "row", gap: spacing.md, flex: 1 }}
                  testID={`enrolled-${it.course_id}`}
                >
                  <Image source={{ uri: thumbUri(it.course) }} style={styles.thumb} contentFit="cover" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={2}>{it.course.title}</Text>
                    <Text style={styles.cardInstr}>{it.course.instructor_name}</Text>
                    <View style={styles.progressWrap}>
                      <View style={styles.progressBg}>
                        <View style={[styles.progressFill, { width: `${pct}%` }]} />
                      </View>
                      <Text style={styles.progressText}>{pct}%</Text>
                    </View>
                    {done ? (
                      <Pressable
                        onPress={() => openCertificate(it.course_id).catch(() => {})}
                        style={styles.certBtn}
                        testID={`certificate-btn-${it.course_id}`}
                      >
                        <Ionicons name="ribbon" size={14} color="#FFF" />
                        <Text style={styles.certBtnText}>Baixar certificado</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  title: { color: colors.onSurface, fontSize: 26, fontWeight: "800" },
  subtitle: { color: colors.onSurfaceSecondary, marginTop: 4, marginBottom: spacing.lg },
  card: { flexDirection: "row", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md },
  thumb: { width: 100, height: 100, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  cardTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "700" },
  cardInstr: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  progressWrap: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  progressBg: { flex: 1, height: 6, backgroundColor: colors.surfaceTertiary, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.brandSecondary, borderRadius: 3 },
  progressText: { color: colors.onSurfaceSecondary, fontSize: 12, minWidth: 32, textAlign: "right" },
  certBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.brandSecondary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, marginTop: spacing.sm },
  certBtnText: { color: "#FFF", fontSize: 12, fontWeight: "700" },
  emptyBox: { alignItems: "center", marginTop: spacing.xxl, gap: spacing.sm },
  emptyTitle: { color: colors.onSurface, fontSize: 18, fontWeight: "800" },
  emptyText: { color: colors.onSurfaceSecondary, textAlign: "center", paddingHorizontal: spacing.xl },
  primaryBtn: { marginTop: spacing.lg, backgroundColor: colors.brandPrimary, paddingHorizontal: spacing.xl, paddingVertical: 14, borderRadius: radius.pill },
  primaryBtnText: { color: colors.onBrandPrimary, fontWeight: "700" },
});
