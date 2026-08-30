import React from "react";
import { View, Text, StyleSheet, TextInput, ScrollView, Pressable, Platform, KeyboardAvoidingView, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { apiFetch, BACKEND_URL, getToken } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";

export default function AdminNewCourse() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [instructor, setInstructor] = React.useState("");
  const [price, setPrice] = React.useState("0");
  const [tags, setTags] = React.useState("");
  const [level, setLevel] = React.useState("iniciante");
  const [thumbPath, setThumbPath] = React.useState<string | null>(null);
  const [thumbPreview, setThumbPreview] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const pickThumb = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setError("Permissão negada"); return; }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      quality: 0.8,
    });
    if (r.canceled || !r.assets?.[0]) return;
    const asset = r.assets[0];
    setThumbPreview(asset.uri);
    setUploading(true);
    setError(null);
    try {
      const tk = await getToken();
      if (Platform.OS === "web") {
        const blob = await (await fetch(asset.uri)).blob();
        const form = new FormData();
        form.append("file", blob, asset.fileName || "thumb.jpg");
        form.append("kind", "image");
        const res = await fetch(`${BACKEND_URL}/api/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tk}` },
          body: form,
        });
        if (!res.ok) throw new Error("upload_failed");
        const j = await res.json();
        setThumbPath(j.path);
      } else {
        const res = await FileSystem.uploadAsync(`${BACKEND_URL}/api/upload`, asset.uri, {
          fieldName: "file",
          httpMethod: "POST",
          headers: { Authorization: `Bearer ${tk}` },
          parameters: { kind: "image" },
          uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        });
        if (res.status !== 200) throw new Error(`upload ${res.status}`);
        const j = JSON.parse(res.body);
        setThumbPath(j.path);
      }
    } catch (e: any) {
      setError(e?.message || "Erro no upload");
    } finally { setUploading(false); }
  };

  const save = async () => {
    if (!title.trim()) { setError("Título é obrigatório"); return; }
    setSaving(true);
    setError(null);
    try {
      const priceNum = parseFloat(price.replace(",", ".")) || 0;
      const tagsList = tags.split(",").map((t) => t.trim()).filter(Boolean);
      const r = await apiFetch("/api/courses", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          subtitle: subtitle.trim(),
          description: description.trim(),
          instructor_name: instructor.trim(),
          price: priceNum,
          tags: tagsList,
          level,
          thumbnail_path: thumbPath,
        }),
      });
      router.replace(`/admin/course/${r.course.course_id}` as any);
    } catch (e: any) {
      setError(e?.message || "Erro ao salvar");
    } finally { setSaving(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable onPress={() => router.back()}><Ionicons name="close" size={26} color={colors.onSurface} /></Pressable>
        <Text style={styles.headerTitle}>Novo curso</Text>
        <View style={{ width: 26 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }} testID="admin-new-form">
        <Pressable onPress={pickThumb} style={styles.thumbPicker} testID="pick-thumb-btn">
          {thumbPreview ? (
            <Image source={{ uri: thumbPreview }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <View style={{ alignItems: "center", gap: 4 }}>
              <Ionicons name="image-outline" size={28} color={colors.onSurfaceSecondary} />
              <Text style={styles.thumbHelp}>Selecionar capa do curso</Text>
            </View>
          )}
          {uploading ? <View style={styles.overlay}><ActivityIndicator color="#FFF" /></View> : null}
        </Pressable>

        <Field label="Título" value={title} onChangeText={setTitle} testID="input-title" />
        <Field label="Subtítulo" value={subtitle} onChangeText={setSubtitle} testID="input-subtitle" />
        <Field label="Descrição" value={description} onChangeText={setDescription} multiline testID="input-description" />
        <Field label="Instrutor" value={instructor} onChangeText={setInstructor} testID="input-instructor" />
        <Field label="Preço (R$)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" testID="input-price" />
        <Field label="Tags (separadas por vírgula)" value={tags} onChangeText={setTags} testID="input-tags" />
        <Field label="Nível" value={level} onChangeText={setLevel} testID="input-level" />

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable onPress={save} disabled={saving} style={styles.saveBtn} testID="save-course-btn">
          {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText}>Salvar curso</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, testID, multiline, ...props }: any) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={fstyles.label}>{label}</Text>
      <TextInput
        {...props}
        multiline={multiline}
        placeholderTextColor={colors.onSurfaceSecondary}
        style={[fstyles.input, multiline && { height: 100, textAlignVertical: "top" }]}
        testID={testID}
      />
    </View>
  );
}

const fstyles = StyleSheet.create({
  label: { color: colors.onSurfaceSecondary, fontSize: 12, marginBottom: 6, fontWeight: "600" },
  input: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, color: colors.onSurface, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, borderWidth: 1, borderColor: colors.border },
});

const styles = StyleSheet.create({
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.xl, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  headerTitle: { color: colors.onSurface, fontSize: 18, fontWeight: "800" },
  thumbPicker: { height: 180, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg, overflow: "hidden" },
  thumbHelp: { color: colors.onSurfaceSecondary, fontSize: 13 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, backgroundColor: colors.surfaceSecondary, borderTopWidth: 1, borderTopColor: colors.border },
  saveBtn: { backgroundColor: colors.brandPrimary, paddingVertical: 14, borderRadius: radius.pill, alignItems: "center" },
  saveText: { color: colors.onBrandPrimary, fontWeight: "800", fontSize: 15 },
  error: { color: colors.error, marginTop: spacing.md },
});
