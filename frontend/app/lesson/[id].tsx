import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator, ScrollView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiFetch, BACKEND_URL, getToken } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";

export default function LessonPlayer() {
  const { id, courseId } = useLocalSearchParams<{ id: string; courseId: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [lesson, setLesson] = useState<any>(null);
  const [course, setCourse] = useState<any>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const isDone = useMemo(() => completed.includes(id as string), [completed, id]);

  useEffect(() => {
    (async () => {
      try {
        const c = await apiFetch(`/api/courses/${courseId}`, { auth: false });
        setCourse(c.course);
        const l = c.course.lessons.find((x: any) => x.lesson_id === id);
        setLesson(l);
        const e = await apiFetch(`/api/enrollments/${courseId}`).catch(() => ({ enrollment: null }));
        setCompleted(e?.enrollment?.completed_lessons ?? []);
        if (l?.video_path) {
          try {
            const tk = await apiFetch(`/api/files/token?path=${encodeURIComponent(l.video_path)}`, { method: "POST" });
            setVideoSrc(`${BACKEND_URL}/api/files/${l.video_path}?token=${tk.token}`);
          } catch (err) {
            const bearer = await getToken();
            if (bearer) setVideoSrc(`${BACKEND_URL}/api/files/${l.video_path}`);
          }
        }
      } finally { setLoading(false); }
    })();
  }, [id, courseId]);

  const player = useVideoPlayer(videoSrc ?? "", (p) => {
    p.loop = false;
  });

  const markComplete = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const r = await apiFetch(`/api/lessons/${id}/progress`, {
        method: "POST",
        body: JSON.stringify({ completed: !isDone }),
      });
      setCompleted(r.completed_lessons);
    } finally { setSaving(false); }
  };

  const goNext = () => {
    if (!course) return;
    const idx = course.lessons.findIndex((x: any) => x.lesson_id === id);
    const next = course.lessons[idx + 1];
    if (next) router.replace(`/lesson/${next.lesson_id}?courseId=${courseId}` as any);
    else router.back();
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>;
  }

  return (
    <View style={styles.root} testID="lesson-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} testID="lesson-back-btn">
          <Ionicons name="chevron-back" size={22} color="#FFF" />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{lesson?.title}</Text>
      </View>

      <View style={styles.videoWrap}>
        {videoSrc ? (
          <VideoView player={player} style={styles.video} contentFit="contain" allowsFullscreen nativeControls />
        ) : (
          <View style={styles.videoPlaceholder}>
            <Ionicons name="videocam-off" size={40} color={colors.onSurfaceSecondary} />
            <Text style={styles.placeholderText}>Aula sem vídeo enviado</Text>
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.xl }}>
        <Text style={styles.title}>{lesson?.title}</Text>
        <Text style={styles.subtitle}>{course?.title}</Text>
        <Text style={styles.body}>{lesson?.description}</Text>

        <View style={{ flexDirection: "row", gap: spacing.md, marginTop: spacing.xl }}>
          <Pressable onPress={markComplete} disabled={saving} style={[styles.actionBtn, isDone && { backgroundColor: colors.brandSecondary }]} testID="mark-complete-btn">
            <Ionicons name={isDone ? "checkmark-circle" : "checkmark-circle-outline"} size={20} color="#FFF" />
            <Text style={styles.actionText}>{isDone ? "Concluída" : "Marcar como concluída"}</Text>
          </Pressable>
        </View>

        <Pressable onPress={goNext} style={[styles.nextBtn, { marginBottom: insets.bottom + spacing.md }]} testID="next-lesson-btn">
          <Text style={styles.nextText}>Próxima aula</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.brandPrimary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.surface },
  backBtn: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceSecondary },
  headerTitle: { flex: 1, color: colors.onSurface, fontWeight: "700" },
  videoWrap: { width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000" },
  video: { width: "100%", height: "100%" },
  videoPlaceholder: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  placeholderText: { color: colors.onSurfaceSecondary },
  title: { color: colors.onSurface, fontSize: 20, fontWeight: "800" },
  subtitle: { color: colors.onSurfaceSecondary, marginTop: 2, marginBottom: spacing.md },
  body: { color: colors.onSurfaceTertiary, fontSize: 14, lineHeight: 21 },
  actionBtn: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.brandPrimary, paddingHorizontal: spacing.lg, paddingVertical: 12, borderRadius: radius.pill },
  actionText: { color: "#FFF", fontWeight: "700" },
  nextBtn: { marginTop: spacing.xl, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill },
  nextText: { color: colors.brandPrimary, fontWeight: "700" },
});
