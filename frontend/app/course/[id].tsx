import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Platform, TextInput } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";
import { thumbUri } from "@/src/components/CourseCard";
import { openCertificate } from "@/src/utils/certificate";

export default function CourseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [course, setCourse] = useState<any>(null);
  const [enrollment, setEnrollment] = useState<any>(null);
  const [tab, setTab] = useState<"overview" | "lessons">("overview");
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);

  const [couponInput, setCouponInput] = useState("");
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [couponInfo, setCouponInfo] = useState<{ code: string; final_price: number; discount_amount: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [certBusy, setCertBusy] = useState(false);

  const load = useCallback(async () => {
    const [c, e] = await Promise.all([
      apiFetch(`/api/courses/${id}`, { auth: false }),
      apiFetch(`/api/enrollments/${id}`).catch(() => ({ enrollment: null })),
    ]);
    setCourse(c.course);
    setEnrollment(e?.enrollment ?? null);
  }, [id]);

  useEffect(() => {
    (async () => {
      try { await load(); } finally { setLoading(false); }
    })();
  }, [load]);

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponBusy(true);
    setCouponMsg(null);
    try {
      const r = await apiFetch("/api/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code, course_id: id }),
        auth: false,
      });
      setCouponInfo({ code, final_price: r.final_price, discount_amount: r.discount_amount });
      setCouponMsg(`Cupom aplicado! Economia de R$ ${r.discount_amount.toFixed(2)}`);
    } catch (e: any) {
      setCouponInfo(null);
      const msg = e?.data?.detail === "expired_coupon" ? "Cupom expirado" : "Cupom inválido";
      setCouponMsg(msg);
    } finally { setCouponBusy(false); }
  };

  const enroll = async () => {
    if (enrolling) return;
    setEnrolling(true);
    try {
      const params = new URLSearchParams({ course_id: id as string });
      if (couponInfo?.code) params.set("coupon_code", couponInfo.code);
      await apiFetch(`/api/enrollments?${params.toString()}`, { method: "POST" });
      if (Platform.OS !== "web") await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await load();
    } catch (e: any) {
      console.warn(e?.message);
    } finally { setEnrolling(false); }
  };

  const openLesson = (lessonId: string) => {
    router.push(`/lesson/${lessonId}?courseId=${id}` as any);
  };

  const downloadCertificate = async () => {
    if (certBusy) return;
    setCertBusy(true);
    try {
      await openCertificate(id as string);
    } catch (e: any) {
      console.warn(e?.message);
    } finally { setCertBusy(false); }
  };

  if (loading || !course) {
    return (
      <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
    );
  }

  const completed: string[] = enrollment?.completed_lessons ?? [];
  const progress = enrollment?.progress ?? 0;
  const isCompleted = progress >= 1.0;
  const displayPrice = couponInfo ? couponInfo.final_price : course.price;

  return (
    <View style={styles.root} testID="course-detail-screen">
      <ScrollView contentContainerStyle={{ paddingBottom: 160 }}>
        <View style={{ height: 260 }}>
          <Image source={{ uri: thumbUri(course) }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={["rgba(13,13,18,0.4)", "rgba(13,13,18,0)", "rgba(13,13,18,0.95)"]} style={StyleSheet.absoluteFill} />
          <Pressable
            onPress={() => router.back()}
            style={[styles.backBtn, { top: insets.top + spacing.sm }]}
            testID="course-back-btn"
          >
            <Ionicons name="chevron-back" size={22} color="#FFF" />
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: spacing.xl, marginTop: -spacing.xl }}>
          {course.tags?.[0] ? (
            <View style={styles.tagPill}><Text style={styles.tagPillText}>{course.tags[0]}</Text></View>
          ) : null}
          <Text style={styles.title} testID="course-title">{course.title}</Text>
          <Text style={styles.subtitle}>{course.subtitle}</Text>
          <View style={styles.metaRow}>
            <View style={styles.metaChip}>
              <Ionicons name="star" size={13} color={colors.warning} />
              <Text style={styles.metaText}>{course.rating?.toFixed(1) ?? "4.8"}</Text>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="people" size={13} color={colors.onSurfaceSecondary} />
              <Text style={styles.metaText}>{course.students ?? 0}</Text>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="play-circle" size={13} color={colors.onSurfaceSecondary} />
              <Text style={styles.metaText}>{course.lessons_count} aulas</Text>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="bar-chart" size={13} color={colors.onSurfaceSecondary} />
              <Text style={styles.metaText}>{course.level}</Text>
            </View>
          </View>

          {/* Segmented control */}
          <View style={styles.segment}>
            {(["overview", "lessons"] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                style={[styles.segmentBtn, tab === k && styles.segmentBtnActive]}
                testID={`segment-${k}`}
              >
                <Text style={[styles.segmentText, tab === k && styles.segmentTextActive]}>
                  {k === "overview" ? "Visão Geral" : `Aulas (${course.lessons_count})`}
                </Text>
              </Pressable>
            ))}
          </View>

          {tab === "overview" ? (
            <View>
              <Text style={styles.section}>Sobre o curso</Text>
              <Text style={styles.body}>{course.description}</Text>
              <Text style={styles.section}>Instrutor</Text>
              <View style={styles.instrRow}>
                {course.instructor_avatar ? (
                  <Image source={{ uri: course.instructor_avatar }} style={styles.instrAvatar} contentFit="cover" />
                ) : (
                  <View style={[styles.instrAvatar, { backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }]}>
                    <Ionicons name="person" size={22} color={colors.onSurfaceSecondary} />
                  </View>
                )}
                <View>
                  <Text style={styles.instrName}>{course.instructor_name}</Text>
                  <Text style={styles.instrSub}>Instrutor</Text>
                </View>
              </View>
              {!enrollment && course.price > 0 ? (
                <View style={styles.couponBox}>
                  <Text style={styles.section}>Tem um cupom?</Text>
                  <View style={styles.couponRow}>
                    <TextInput
                      value={couponInput}
                      onChangeText={(t) => setCouponInput(t.toUpperCase())}
                      placeholder="Digite o código"
                      placeholderTextColor={colors.onSurfaceSecondary}
                      autoCapitalize="characters"
                      style={styles.couponInput}
                      testID="coupon-input"
                    />
                    <Pressable
                      onPress={applyCoupon}
                      disabled={couponBusy || !couponInput.trim()}
                      style={styles.couponBtn}
                      testID="coupon-apply-btn"
                    >
                      {couponBusy ? <ActivityIndicator color="#FFF" size="small" /> : (
                        <Text style={styles.couponBtnText}>Aplicar</Text>
                      )}
                    </Pressable>
                  </View>
                  {couponMsg ? (
                    <Text style={[styles.couponMsg, couponInfo ? { color: colors.success } : { color: colors.error }]}>
                      {couponMsg}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={{ marginTop: spacing.md }}>
              {course.lessons.length === 0 ? (
                <Text style={styles.body}>Nenhuma aula publicada ainda.</Text>
              ) : (
                course.lessons.map((l: any, idx: number) => {
                  const isComplete = completed.includes(l.lesson_id);
                  return (
                    <Pressable
                      key={l.lesson_id}
                      onPress={() => enrollment && openLesson(l.lesson_id)}
                      style={styles.lessonRow}
                      testID={`lesson-row-${l.lesson_id}`}
                    >
                      <View style={[styles.lessonNum, isComplete && { backgroundColor: colors.brandSecondary }]}>
                        {isComplete ? (
                          <Ionicons name="checkmark" size={16} color="#FFF" />
                        ) : (
                          <Text style={styles.lessonNumText}>{idx + 1}</Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lessonTitle}>{l.title}</Text>
                        <Text style={styles.lessonMeta}>{l.duration_minutes} min · {l.video_path ? "Vídeo" : "Sem vídeo"}</Text>
                      </View>
                      {enrollment ? (
                        <Ionicons name="play-circle" size={26} color={colors.brandPrimary} />
                      ) : (
                        <Ionicons name="lock-closed" size={18} color={colors.onSurfaceSecondary} />
                      )}
                    </Pressable>
                  );
                })
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Sticky CTA */}
      <View style={[styles.ctaBar, { paddingBottom: insets.bottom + spacing.md }]}>
        {enrollment ? (
          <>
            <View style={{ flex: 1 }}>
              <Text style={styles.priceLabel}>Progresso</Text>
              <View style={styles.progressWrap}>
                <View style={styles.progressBg}>
                  <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
                </View>
                <Text style={styles.progressPct}>{Math.round(progress * 100)}%</Text>
              </View>
            </View>
            {isCompleted ? (
              <Pressable
                style={[styles.ctaBtn, { backgroundColor: colors.brandSecondary }]}
                onPress={downloadCertificate}
                disabled={certBusy}
                testID="certificate-btn"
              >
                {certBusy ? <ActivityIndicator color="#FFF" /> : (
                  <>
                    <Ionicons name="ribbon" size={18} color="#FFF" />
                    <Text style={styles.ctaText}>Certificado</Text>
                  </>
                )}
              </Pressable>
            ) : (
              <Pressable
                style={styles.ctaBtn}
                onPress={() => course.lessons?.[0] && openLesson(course.lessons[0].lesson_id)}
                testID="continue-btn"
              >
                <Ionicons name="play" size={18} color={colors.onBrandPrimary} />
                <Text style={styles.ctaText}>Continuar</Text>
              </Pressable>
            )}
          </>
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <Text style={styles.priceLabel}>{course.price > 0 ? "Investimento" : "Grátis"}</Text>
              {course.price > 0 ? (
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                  <Text style={styles.price}>R$ {displayPrice.toFixed(2)}</Text>
                  {couponInfo ? <Text style={styles.priceOld}>R$ {course.price.toFixed(2)}</Text> : null}
                </View>
              ) : null}
            </View>
            <Pressable style={styles.ctaBtn} onPress={enroll} disabled={enrolling} testID="enroll-btn">
              {enrolling ? <ActivityIndicator color={colors.onBrandPrimary} /> : (
                <>
                  <Ionicons name="flash" size={18} color={colors.onBrandPrimary} />
                  <Text style={styles.ctaText}>Matricular-se</Text>
                </>
              )}
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  backBtn: { position: "absolute", left: spacing.lg, width: 40, height: 40, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  tagPill: { alignSelf: "flex-start", backgroundColor: colors.brandTertiary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, marginBottom: spacing.sm },
  tagPillText: { color: colors.onBrandTertiary, fontSize: 11, fontWeight: "700" },
  title: { color: colors.onSurface, fontSize: 24, fontWeight: "800" },
  subtitle: { color: colors.onSurfaceSecondary, fontSize: 14, marginTop: spacing.xs },
  metaRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, flexWrap: "wrap" },
  metaChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.surfaceSecondary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  metaText: { color: colors.onSurfaceTertiary, fontSize: 12 },
  segment: { flexDirection: "row", backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: 4, marginTop: spacing.xl, marginBottom: spacing.lg },
  segmentBtn: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: radius.sm },
  segmentBtnActive: { backgroundColor: colors.brandSecondary },
  segmentText: { color: colors.onSurfaceSecondary, fontWeight: "700", fontSize: 13 },
  segmentTextActive: { color: colors.onBrandSecondary },
  section: { color: colors.onSurface, fontSize: 16, fontWeight: "700", marginTop: spacing.md, marginBottom: spacing.sm },
  body: { color: colors.onSurfaceTertiary, fontSize: 14, lineHeight: 21 },
  instrRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md },
  instrAvatar: { width: 48, height: 48, borderRadius: radius.pill },
  instrName: { color: colors.onSurface, fontWeight: "700" },
  instrSub: { color: colors.onSurfaceSecondary, fontSize: 12 },
  lessonRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.sm },
  lessonNum: { width: 34, height: 34, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  lessonNumText: { color: colors.onSurface, fontWeight: "700" },
  lessonTitle: { color: colors.onSurface, fontWeight: "600" },
  lessonMeta: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  ctaBar: { position: "absolute", bottom: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  priceLabel: { color: colors.onSurfaceSecondary, fontSize: 12 },
  price: { color: colors.brandPrimary, fontSize: 20, fontWeight: "800" },
  priceOld: { color: colors.onSurfaceSecondary, fontSize: 13, textDecorationLine: "line-through" },
  progressWrap: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: 4 },
  progressBg: { flex: 1, height: 6, backgroundColor: colors.surfaceTertiary, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.brandSecondary, borderRadius: 3 },
  progressPct: { color: colors.onSurface, fontSize: 12, fontWeight: "700", minWidth: 32, textAlign: "right" },
  couponBox: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, borderWidth: 1, borderColor: colors.border },
  couponRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  couponInput: { flex: 1, backgroundColor: colors.surfaceTertiary, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, color: colors.onSurface, fontSize: 14 },
  couponBtn: { backgroundColor: colors.brandSecondary, paddingHorizontal: spacing.lg, paddingVertical: 12, borderRadius: radius.md },
  couponBtnText: { color: "#FFF", fontWeight: "700" },
  couponMsg: { marginTop: spacing.sm, fontSize: 13, fontWeight: "600" },
  ctaBtn: { flexDirection: "row", gap: spacing.sm, alignItems: "center", backgroundColor: colors.brandPrimary, paddingHorizontal: spacing.xl, paddingVertical: 14, borderRadius: radius.pill },
  ctaText: { color: colors.onBrandPrimary, fontWeight: "800" },
});
