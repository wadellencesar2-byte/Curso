import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Platform, KeyboardAvoidingView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { useAuth } from "@/src/auth/AuthContext";
import { apiFetch } from "@/src/api/client";
import { colors, radius, spacing } from "@/src/theme";

type Coupon = {
  code: string;
  discount_percent: number;
  valid_until: string;
  active: boolean;
};

export default function AdminCoupons() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("10");
  const [days, setDays] = useState("30");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await apiFetch("/api/admin/coupons");
    setCoupons(data.coupons);
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]));

  if (!user?.is_admin) {
    return (
      <View style={styles.center}>
        <Text style={{ color: colors.onSurface }}>Acesso restrito a administradores.</Text>
      </View>
    );
  }

  const create = async () => {
    setError(null);
    const codeTrim = code.trim().toUpperCase();
    const percentNum = parseFloat(percent);
    const daysNum = parseInt(days) || 30;
    if (!codeTrim) { setError("Informe um código"); return; }
    if (!(percentNum > 0 && percentNum <= 100)) { setError("Percentual entre 1 e 100"); return; }
    setCreating(true);
    try {
      await apiFetch("/api/admin/coupons", {
        method: "POST",
        body: JSON.stringify({ code: codeTrim, discount_percent: percentNum, valid_days: daysNum }),
      });
      setCode("");
      await load();
    } catch (e: any) {
      const msg = e?.data?.detail === "coupon_exists" ? "Já existe um cupom com esse código" : (e?.message || "Erro");
      setError(msg);
    } finally { setCreating(false); }
  };

  const remove = async (c: string) => {
    try {
      await apiFetch(`/api/admin/coupons/${c}`, { method: "DELETE" });
      await load();
    } catch {}
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable onPress={() => router.back()} testID="coupons-back"><Ionicons name="chevron-back" size={26} color={colors.onSurface} /></Pressable>
        <Text style={styles.headerTitle}>Cupons de Desconto</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}>
        <Text style={styles.section}>Criar novo cupom</Text>
        <View style={styles.card}>
          <Field label="Código" value={code} onChangeText={(t: string) => setCode(t.toUpperCase())} placeholder="EX: BEMVINDO" autoCapitalize="characters" testID="coupon-code-input" />
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Field label="Desconto (%)" value={percent} onChangeText={setPercent} keyboardType="numeric" testID="coupon-percent-input" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Validade (dias)" value={days} onChangeText={setDays} keyboardType="numeric" testID="coupon-days-input" />
            </View>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={create} disabled={creating} style={styles.primaryBtn} testID="create-coupon-btn">
            {creating ? <ActivityIndicator color="#FFF" /> : (
              <>
                <Ionicons name="add-circle" size={18} color="#FFF" />
                <Text style={styles.primaryBtnText}>Criar cupom</Text>
              </>
            )}
          </Pressable>
        </View>

        <Text style={[styles.section, { marginTop: spacing.xl }]}>Cupons ativos</Text>
        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xl }} />
        ) : coupons.length === 0 ? (
          <Text style={styles.empty}>Nenhum cupom criado ainda.</Text>
        ) : (
          coupons.map((c) => {
            const validUntil = new Date(c.valid_until);
            const expired = validUntil.getTime() < Date.now();
            return (
              <View key={c.code} style={styles.couponCard} testID={`coupon-${c.code}`}>
                <View style={styles.couponLeft}>
                  <Text style={styles.couponCode}>{c.code}</Text>
                  <Text style={styles.couponPct}>{c.discount_percent}% OFF</Text>
                  <Text style={[styles.couponValid, expired && { color: colors.error }]}>
                    {expired ? "Expirado" : `Válido até ${validUntil.toLocaleDateString("pt-BR")}`}
                  </Text>
                </View>
                <Pressable onPress={() => remove(c.code)} style={styles.deleteBtn} testID={`delete-coupon-${c.code}`}>
                  <Ionicons name="trash-outline" size={20} color={colors.error} />
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, testID, ...props }: any) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={fs.label}>{label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={colors.onSurfaceSecondary}
        style={fs.input}
        testID={testID}
      />
    </View>
  );
}

const fs = StyleSheet.create({
  label: { color: colors.onSurfaceSecondary, fontSize: 12, marginBottom: 6, fontWeight: "600" },
  input: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.md, color: colors.onSurface, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, borderWidth: 1, borderColor: colors.border },
});

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.xl, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  headerTitle: { color: colors.onSurface, fontSize: 20, fontWeight: "800" },
  section: { color: colors.onSurface, fontSize: 16, fontWeight: "700", marginBottom: spacing.md },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  primaryBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, backgroundColor: colors.brandPrimary, paddingVertical: 14, borderRadius: radius.pill },
  primaryBtnText: { color: "#FFF", fontWeight: "800" },
  error: { color: colors.error, marginBottom: spacing.sm },
  empty: { color: colors.onSurfaceSecondary, textAlign: "center", marginTop: spacing.md },
  couponCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.sm, borderLeftWidth: 4, borderLeftColor: colors.brandSecondary },
  couponLeft: { flex: 1 },
  couponCode: { color: colors.onSurface, fontSize: 17, fontWeight: "800", letterSpacing: 1 },
  couponPct: { color: colors.brandPrimary, fontSize: 14, fontWeight: "700", marginTop: 2 },
  couponValid: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 4 },
  deleteBtn: { padding: spacing.sm },
});
