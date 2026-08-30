import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, TextInput, ScrollView, Pressable, Platform, KeyboardAvoidingView, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { apiFetch, BACKEND_URL, getToken } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";
import { thumbUri } from "@/src/components/CourseCard";

export default function AdminEditCourse() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [course, setCourse] = useState<any>(null);
  const [lessons, setLessons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newLessonTitle, setNewLessonTitle] = useState("");
  const [newLessonDur, setNewLessonDur] = useState("10");
  const [adding, setAdding] = useState(false);
  const [uploadingLessonId, setUploadingLessonId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const c = await apiFetch(`/api/courses/${id}`, { auth: false });
    setCourse(c.course);
    setLessons(c.course.lessons);
  }, [id]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const addLesson = async () => {
    if (!newLessonTitle.trim()) return;
    setAdding(true);
    try {
      await apiFetch(`/api/courses/${id}/lessons`, {
        method: "POST",
        body: JSON.stringify({
          title: newLessonTitle.trim(),
          duration_minutes: parseInt(newLessonDur) || 10,
        }),
      });
      setNewLessonTitle("");
      await load();
    } catch (e: any) {
      setError(e?.message || "Erro");
    } finally { setAdding(false); }
  };

  const deleteLesson = async (lid: string) => {
    try {
      await apiFetch(`/api/lessons/${lid}`, { method: "DELETE" });
      await load();
    } catch {}
  };

  const deleteCourse = async () => {
    try {
      await apiFetch(`/api/courses/${id}`, { method: "DELETE" });
      router.back();
    } catch {}
  };

  const uploadVideoFor = async (lesson: any) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setError("Permissão negada"); return; }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"] as any,
      quality: 1,
    });
    if (r.canceled || !r.assets?.[0]) return;
    const asset = r.assets[0];
    setUploadingLessonId(lesson.lesson_id);
    setError(null);
    try {
      const tk = await getToken();
      let path: string | null = null;
      if (Platform.OS === "web") {
        const blob = await (await fetch(asset.uri)).blob();
        const form = new FormData();
        form.append("file", blob, asset.fileName || "video.mp4");
        form.append("kind", "video");
        const res = await fetch(`${BACKEND_URL}/api/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tk}` },
          body: form,
        });
        if (!res.ok) throw new Error("upload_failed");
        const j = await res.json();
        path = j.path;
      } else {
        const res = await FileSystem.uploadAsync(`${BACKEND_URL}/api/upload`, asset.uri, {
          fieldName: "file",
          httpMethod: "POST",
          headers: { Authorization: `Bearer ${tk}` },
          parameters: { kind: "video" },
          uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        });
        if (res.status !== 200) throw new Error(`upload ${res.status}`);
        path = JSON.parse(res.body).path;
      }
      // Update lesson via re-create? we don't have a lesson update endpoint. Add one below.
      await apiFetch(`/api/lessons/${lesson.lesson_id}/video`, {
        method: "POST",
        body: JSON.stringify({ video_path: path }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message || "Erro no upload");
    } finally {
      setUploadingLessonId(null);
    }
  };

  if (loading || !course) return <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable onPress={() => router.back()} testID="admin-edit-back"><Ionicons name="chevron-back" size={26} color={colors.onSurface} /></Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{course.title}</Text>
        <Pressable onPress={deleteCourse} testID="admin-delete-course"><Ionicons name="trash-outline" size={22} color={colors.error} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}>
        <View style={styles.cover}>
          <Image source={{ uri: thumbUri(course) }} style={StyleSheet.absoluteFill} contentFit="cover" />
        </View>

        <Text style={styles.section}>Aulas ({lessons.length})</Text>
        {lessons.map((l, idx) => (
          <View key={l.lesson_id} style={styles.lessonRow}>
            <View style={styles.numBox}><Text style={styles.numText}>{idx + 1}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lessonTitle}>{l.title}</Text>
              <Text style={styles.lessonMeta}>
                {l.duration_minutes} min · {l.video_path ? "✓ Vídeo enviado" : "sem vídeo"}
              </Text>
            </View>
            <Pressable
              onPress={() => uploadVideoFor(l)}
              disabled={!!uploadingLessonId}
              style={styles.iconBtn}
              testID={`upload-video-${l.lesson_id}`}
            >
              {uploadingLessonId === l.lesson_id ? <ActivityIndicator color={colors.brandPrimary} /> : (
                <Ionicons name={l.video_path ? "cloud-done" : "cloud-upload"} size={20} color={colors.brandPrimary} />
              )}
            </Pressable>
            <Pressable onPress={() => deleteLesson(l.lesson_id)} style={styles.iconBtn} testID={`del-lesson-${l.lesson_id}`}>
              <Ionicons name="trash-outline" size={18} color={colors.error} />
            </Pressable>
          </View>
        ))}

        <Text style={styles.section}>Adicionar aula</Text>
        <TextInput
          value={newLessonTitle}
          onChangeText={setNewLessonTitle}
          placeholder="Título da aula"
          placeholderTextColor={colors.onSurfaceSecondary}
          style={styles.input}
          testID="new-lesson-title"
        />
        <TextInput
          value={newLessonDur}
          onChangeText={setNewLessonDur}
          placeholder="Duração (min)"
          placeholderTextColor={colors.onSurfaceSecondary}
          style={styles.input}
          keyboardType="numeric"
          testID="new-lesson-dur"
        />
        <Pressable onPress={addLesson} disabled={adding} style={styles.addBtn} testID="add-lesson-btn">
          {adding ? <ActivityIndicator color="#FFF" /> : (
            <>
              <Ionicons name="add-circle" size={18} color="#FFF" />
              <Text style={styles.addText}>Adicionar aula</Text>
            </>
          )}
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.xl, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: spacing.md },
  headerTitle: { flex: 1, color: colors.onSurface, fontSize: 17, fontWeight: "800" },
  cover: { height: 160, borderRadius: radius.lg, overflow: "hidden", marginBottom: spacing.lg, backgroundColor: colors.surfaceSecondary },
  section: { color: colors.onSurface, fontSize: 16, fontWeight: "700", marginTop: spacing.md, marginBottom: spacing.sm },
  lessonRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.sm },
  numBox: { width: 30, height: 30, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  numText: { color: colors.onSurface, fontWeight: "700" },
  lessonTitle: { color: colors.onSurface, fontWeight: "600" },
  lessonMeta: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  iconBtn: { padding: 6 },
  input: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, color: colors.onSurface, paddingHorizontal: spacing.md, paddingVertical: 12, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  addBtn: { flexDirection: "row", gap: 6, backgroundColor: colors.brandPrimary, paddingVertical: 14, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  addText: { color: "#FFF", fontWeight: "800" },
  error: { color: colors.error, marginTop: spacing.md },
});
