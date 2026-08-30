import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, radius, spacing } from "@/src/theme";
import { BACKEND_URL } from "@/src/api/client";

export type CourseLite = {
  course_id: string;
  title: string;
  subtitle?: string;
  instructor_name?: string;
  thumbnail_path?: string | null;
  thumbnail_url?: string | null;
  price: number;
  tags?: string[];
  rating?: number;
  students?: number;
  level?: string;
  lessons_count?: number;
};

export function thumbUri(course: { thumbnail_url?: string | null; thumbnail_path?: string | null }, token?: string | null) {
  if (course.thumbnail_url) return course.thumbnail_url;
  if (course.thumbnail_path && token) {
    return `${BACKEND_URL}/api/files/${course.thumbnail_path}?token=${token}`;
  }
  return "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800";
}

export function HeroCourseCard({ course, width, height, thumbToken }: { course: CourseLite; width: number; height: number; thumbToken?: string | null }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push(`/course/${course.course_id}` as any)}
      style={[styles.heroCard, { width, height }]}
      testID={`hero-card-${course.course_id}`}
    >
      <Image source={{ uri: thumbUri(course, thumbToken) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      <LinearGradient colors={["rgba(13,13,18,0)", "rgba(13,13,18,0.85)"]} style={StyleSheet.absoluteFill} />
      <View style={styles.heroInner}>
        {course.tags && course.tags[0] ? (
          <View style={styles.tagPill}><Text style={styles.tagPillText}>{course.tags[0]}</Text></View>
        ) : null}
        <Text style={styles.heroTitle} numberOfLines={2}>{course.title}</Text>
        <View style={styles.heroFooter}>
          <View style={styles.rowCenter}>
            <Ionicons name="star" size={14} color={colors.warning} />
            <Text style={styles.heroMeta}>  {course.rating?.toFixed(1) ?? "4.8"}   ·   {course.students ?? 0} alunos</Text>
          </View>
          <Text style={styles.heroPrice}>{course.price > 0 ? `R$ ${course.price.toFixed(2)}` : "Grátis"}</Text>
        </View>
      </View>
    </Pressable>
  );
}

export function CourseListCard({ course, thumbToken }: { course: CourseLite; thumbToken?: string | null }) {
  const router = useRouter();
  return (
    <Pressable
      style={styles.listCard}
      onPress={() => router.push(`/course/${course.course_id}` as any)}
      testID={`course-card-${course.course_id}`}
    >
      <Image source={{ uri: thumbUri(course, thumbToken) }} style={styles.listThumb} contentFit="cover" />
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle} numberOfLines={2}>{course.title}</Text>
        <Text style={styles.listInstructor} numberOfLines={1}>{course.instructor_name}</Text>
        <View style={styles.listMetaRow}>
          <Ionicons name="star" size={12} color={colors.warning} />
          <Text style={styles.listMeta}>  {course.rating?.toFixed(1) ?? "4.8"}  ·  {course.lessons_count ?? 0} aulas</Text>
        </View>
        <Text style={styles.listPrice}>{course.price > 0 ? `R$ ${course.price.toFixed(2)}` : "Grátis"}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heroCard: { borderRadius: radius.lg, overflow: "hidden", marginRight: spacing.md, backgroundColor: colors.surfaceSecondary },
  heroInner: { position: "absolute", left: spacing.lg, right: spacing.lg, bottom: spacing.lg },
  tagPill: { alignSelf: "flex-start", backgroundColor: colors.brandTertiary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, marginBottom: spacing.sm },
  tagPillText: { color: colors.onBrandTertiary, fontSize: 11, fontWeight: "600" },
  heroTitle: { color: "#FFF", fontSize: 20, fontWeight: "800", marginBottom: spacing.sm },
  heroFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowCenter: { flexDirection: "row", alignItems: "center" },
  heroMeta: { color: colors.onSurfaceTertiary, fontSize: 12 },
  heroPrice: { color: colors.brandPrimary, fontSize: 15, fontWeight: "800" },

  listCard: { flexDirection: "row", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md },
  listThumb: { width: 110, height: 100, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  listTitle: { color: colors.onSurface, fontSize: 15, fontWeight: "700" },
  listInstructor: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  listMetaRow: { flexDirection: "row", alignItems: "center", marginTop: spacing.xs },
  listMeta: { color: colors.onSurfaceTertiary, fontSize: 11 },
  listPrice: { color: colors.brandPrimary, fontSize: 14, fontWeight: "800", marginTop: spacing.xs },
});
