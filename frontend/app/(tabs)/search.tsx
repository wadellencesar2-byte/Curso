import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";
import { CourseLite, CourseListCard } from "@/src/components/CourseCard";

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<string[]>(["Todos"]);
  const [tag, setTag] = useState("Todos");
  const [results, setResults] = useState<CourseLite[]>([]);
  const [loading, setLoading] = useState(true);

  const search = useCallback(async (q: string, t: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (t && t !== "Todos") params.set("tag", t);
    const data = await apiFetch(`/api/courses?${params.toString()}`, { auth: false });
    setResults(data.courses);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const t = await apiFetch("/api/courses/tags", { auth: false });
        setTags(t.tags);
        await search("", "Todos");
      } finally { setLoading(false); }
    })();
  }, [search]);

  useEffect(() => {
    const h = setTimeout(() => {
      setLoading(true);
      search(query, tag).finally(() => setLoading(false));
    }, 350);
    return () => clearTimeout(h);
  }, [query, tag, search]);

  return (
    <View style={styles.root} testID="search-screen">
      <View style={[styles.headerWrap, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.title}>Explorar cursos</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={colors.onSurfaceSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar cursos, instrutores..."
            placeholderTextColor={colors.onSurfaceSecondary}
            style={styles.searchInput}
            testID="search-input"
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}
          style={{ height: 56 }}
        >
          {tags.map((t) => {
            const active = t === tag;
            return (
              <View key={t}>
                <Text
                  onPress={() => setTag(t)}
                  style={[styles.chip, active && styles.chipActive]}
                  testID={`search-chip-${t}`}
                >
                  {t}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: spacing.md, paddingBottom: 120 }}>
        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} style={{ marginVertical: spacing.xl }} />
        ) : results.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="search-outline" size={40} color={colors.onSurfaceSecondary} />
            <Text style={styles.empty}>Nenhum resultado encontrado</Text>
          </View>
        ) : (
          results.map((c) => <CourseListCard key={c.course_id} course={c} />)
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  headerWrap: { paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider, backgroundColor: colors.surface },
  title: { color: colors.onSurface, fontSize: 22, fontWeight: "800", paddingHorizontal: spacing.xl, marginBottom: spacing.md },
  searchBar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.xl, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, paddingHorizontal: spacing.md, height: 48, marginBottom: spacing.sm },
  searchInput: { flex: 1, color: colors.onSurface, fontSize: 15, height: "100%" },
  chip: { flexShrink: 0, paddingHorizontal: 14, height: 36, lineHeight: 36, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, color: colors.onSurfaceSecondary, fontSize: 13, fontWeight: "600", overflow: "hidden" },
  chipActive: { backgroundColor: colors.brandTertiary, borderColor: colors.brandSecondary, color: colors.onBrandTertiary },
  emptyBox: { alignItems: "center", padding: spacing.xxl, gap: spacing.md },
  empty: { color: colors.onSurfaceSecondary, fontSize: 14 },
});
