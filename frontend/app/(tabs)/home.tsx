import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable, FlatList, Dimensions } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/auth/AuthContext";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";
import { CourseLite, HeroCourseCard, CourseListCard } from "@/src/components/CourseCard";

const { width: SCREEN_W } = Dimensions.get("window");
const HERO_W = Math.min(SCREEN_W - spacing.xl * 2, 340);
const HERO_H = 200;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const [courses, setCourses] = useState<CourseLite[]>([]);
  const [tags, setTags] = useState<string[]>(["Todos"]);
  const [selectedTag, setSelectedTag] = useState<string>("Todos");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (tag?: string) => {
    const q = tag && tag !== "Todos" ? `?tag=${encodeURIComponent(tag)}` : "";
    const [c, t] = await Promise.all([
      apiFetch(`/api/courses${q}`, { auth: false }),
      apiFetch("/api/courses/tags", { auth: false }),
    ]);
    setCourses(c.courses);
    setTags(t.tags);
  }, []);

  useEffect(() => {
    (async () => {
      try { await load(); } finally { setLoading(false); }
    })();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(selectedTag); } finally { setRefreshing(false); }
  };

  const selectTag = async (t: string) => {
    setSelectedTag(t);
    setLoading(true);
    try { await load(t); } finally { setLoading(false); }
  };

  const featured = courses.slice(0, 5);
  const trending = courses.slice(0, 20);

  return (
    <View style={styles.root} testID="home-screen">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl tintColor={colors.brandPrimary} refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.hi} testID="home-hi">Olá, {user?.name?.split(" ")[0] || "aluno"}</Text>
            <Text style={styles.hiSub}>O que vamos aprender hoje?</Text>
          </View>
          <Pressable onPress={() => router.push("/(tabs)/profile" as any)} testID="home-avatar">
            {user?.picture ? (
              <Image source={{ uri: user.picture }} style={styles.avatar} contentFit="cover" />
            ) : (
              <View style={[styles.avatar, { backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }]}>
                <Ionicons name="person" size={20} color={colors.onSurfaceSecondary} />
              </View>
            )}
          </Pressable>
        </View>

        {/* Featured hero */}
        <Text style={styles.section}>Em destaque</Text>
        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} style={{ marginVertical: spacing.xl }} />
        ) : (
          <FlatList
            data={featured}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(i) => i.course_id}
            contentContainerStyle={{ paddingHorizontal: spacing.xl }}
            renderItem={({ item }) => <HeroCourseCard course={item} width={HERO_W} height={HERO_H} />}
          />
        )}

        {/* Tags */}
        <Text style={[styles.section, { marginTop: spacing.xl }]}>Categorias</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}
          style={{ height: 56 }}
        >
          {tags.map((t) => {
            const active = t === selectedTag;
            return (
              <Pressable
                key={t}
                onPress={() => selectTag(t)}
                style={[styles.chip, active && styles.chipActive]}
                testID={`chip-${t}`}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{t}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Trending list */}
        <Text style={[styles.section, { marginTop: spacing.md }]}>
          {selectedTag === "Todos" ? "Mais populares" : selectedTag}
        </Text>
        <View style={{ paddingHorizontal: spacing.xl }}>
          {trending.length === 0 ? (
            <Text style={styles.empty}>Nenhum curso encontrado para essa categoria.</Text>
          ) : (
            trending.map((c) => <CourseListCard key={c.course_id} course={c} />)
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.xl, marginBottom: spacing.lg, gap: spacing.md },
  hi: { color: colors.onSurface, fontSize: 22, fontWeight: "800" },
  hiSub: { color: colors.onSurfaceSecondary, fontSize: 13, marginTop: 2 },
  avatar: { width: 44, height: 44, borderRadius: radius.pill },
  section: { color: colors.onSurface, fontSize: 18, fontWeight: "700", paddingHorizontal: spacing.xl, marginBottom: spacing.md },
  chip: { height: 36, flexShrink: 0, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center" },
  chipActive: { backgroundColor: colors.brandTertiary, borderColor: colors.brandSecondary },
  chipText: { color: colors.onSurfaceSecondary, fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: colors.onBrandTertiary },
  empty: { color: colors.onSurfaceSecondary, textAlign: "center", padding: spacing.xl },
});
