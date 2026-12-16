// Grundbausteine der Oberfläche: Knöpfe, Eingabefelder, Hinweise, leere Zustände.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { C, R, S } from "../lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Screen({
  children,
  scroll = false,
  edges = ["top", "bottom"],
  style,
  testID,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: ("top" | "bottom" | "left" | "right")[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <SafeAreaView edges={edges} style={[st.screen, style]} testID={testID}>
      {/* Die App zeichnet bis an den Rand (Android „edge-to-edge“): Ohne das hier würde die
          Tastatur untere Eingabefelder und Knöpfe verdecken. */}
      <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"} style={{ flex: 1 }}>
        {scroll ? (
          <ScrollView contentContainerStyle={st.scrollBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          children
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Header({ title, right, back = true, onBack }: { title: string; right?: ReactNode; back?: boolean; onBack?: () => void }) {
  return (
    <View style={st.header}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zurück"
          hitSlop={12}
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
          style={st.headerBtn}
        >
          <Ionicons name="chevron-back" size={26} color={C.text} />
        </Pressable>
      ) : (
        <View style={st.headerBtn} />
      )}
      <Text style={st.headerTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={[st.headerBtn, { alignItems: "flex-end" }]}>{right}</View>
    </View>
  );
}

type BtnProps = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Btn({ label, onPress, variant = "primary", icon, loading, disabled, small, style, testID }: BtnProps) {
  const bg = { primary: C.primary, secondary: C.card2, ghost: "transparent", danger: C.danger }[variant];
  const fg = { primary: C.onPrimary, secondary: C.text, ghost: C.text, danger: "#fff" }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        st.btn,
        small && st.btnSmall,
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.8 : 1 },
        variant === "ghost" && { borderWidth: 1, borderColor: C.line },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 20} color={fg} /> : null}
          <Text style={[st.btnText, small && { fontSize: 14 }, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconBtn({ icon, onPress, label, color = C.text, size = 24, testID }: { icon: IconName; onPress: () => void; label: string; color?: string; size?: number; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={({ pressed }) => [{ padding: 6, opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Field({
  label,
  error,
  hint,
  right,
  ...rest
}: TextInputProps & { label: string; error?: string | null; hint?: string | null; right?: ReactNode }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: S.l }}>
      <Text style={st.label}>{label}</Text>
      <View style={[st.inputWrap, focused && { borderColor: C.primary }, !!error && { borderColor: C.danger }]}>
        <TextInput
          placeholderTextColor={C.faint}
          style={[st.input, rest.multiline && { minHeight: 80, textAlignVertical: "top", paddingTop: 12 }]}
          accessibilityLabel={label}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
        />
        {right}
      </View>
      {error ? <Text style={st.err}>{error}</Text> : hint ? <Text style={st.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Notice({ kind = "error", text, testID }: { kind?: "error" | "info" | "ok"; text: string | null | undefined; testID?: string }) {
  if (!text) return null;
  const color = kind === "error" ? C.danger : kind === "ok" ? C.ok : C.violet;
  const icon: IconName = kind === "error" ? "alert-circle" : kind === "ok" ? "checkmark-circle" : "information-circle";
  return (
    <View testID={testID} accessibilityRole="alert" style={[st.notice, { borderColor: color }]}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={st.noticeText}>{text}</Text>
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={st.empty}>
      <Ionicons name={icon} size={44} color={C.faint} />
      <Text style={st.emptyTitle}>{title}</Text>
      {text ? <Text style={st.emptyText}>{text}</Text> : null}
      {action ? <View style={{ marginTop: S.l }}>{action}</View> : null}
    </View>
  );
}

export function Loading({ text }: { text?: string }) {
  return (
    <View style={st.empty}>
      <ActivityIndicator color={C.primary} size="large" />
      {text ? <Text style={[st.emptyText, { marginTop: S.m }]}>{text}</Text> : null}
    </View>
  );
}

export function ErrorState({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <Empty icon="cloud-offline-outline" title="Das hat nicht geklappt" text={text} action={<Btn label="Nochmal versuchen" icon="refresh" variant="secondary" onPress={onRetry} />} />;
}

export function Chip({ label, active, onPress, testID }: { label: string; active?: boolean; onPress?: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[st.chip, active && { backgroundColor: C.primary, borderColor: C.primary }]}
    >
      <Text style={[st.chipText, active && { color: C.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

export function Check({ value, onChange, children, testID }: { value: boolean; onChange: (v: boolean) => void; children: ReactNode; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={st.check}>
      <Ionicons name={value ? "checkbox" : "square-outline"} size={24} color={value ? C.primary : C.dim} />
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export function Row({ icon, label, onPress, danger, right, testID }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; right?: ReactNode; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.card2 }]}>
      <Ionicons name={icon} size={22} color={danger ? C.danger : C.text} />
      <Text style={[st.rowText, danger && { color: C.danger }]}>{label}</Text>
      {right ?? <Ionicons name="chevron-forward" size={18} color={C.faint} />}
    </Pressable>
  );
}

export const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  scrollBody: { padding: S.xl, paddingBottom: 48 },
  header: { height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: S.s, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  headerBtn: { width: 64, paddingHorizontal: 6 },
  headerTitle: { flex: 1, color: C.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  btn: { minHeight: 52, borderRadius: R.m, paddingHorizontal: S.xl, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  btnSmall: { minHeight: 38, paddingHorizontal: S.l, borderRadius: R.s },
  btnText: { fontSize: 16, fontWeight: "700" },
  label: { color: C.dim, fontSize: 13, fontWeight: "600", marginBottom: 6 },
  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderRadius: R.m, borderWidth: 1, borderColor: C.line },
  input: { flex: 1, color: C.text, fontSize: 16, paddingHorizontal: 14, minHeight: 50 },
  err: { color: C.danger, fontSize: 13, marginTop: 6 },
  hint: { color: C.faint, fontSize: 13, marginTop: 6 },
  notice: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: R.m, borderWidth: 1, backgroundColor: C.card, marginBottom: S.l },
  noticeText: { color: C.text, flex: 1, fontSize: 14, lineHeight: 20 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: S.xl, minHeight: 260 },
  emptyTitle: { color: C.text, fontSize: 18, fontWeight: "700", marginTop: S.m, textAlign: "center" },
  emptyText: { color: C.dim, fontSize: 14, marginTop: 6, textAlign: "center", lineHeight: 20, maxWidth: 320 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  chipText: { color: C.text, fontSize: 14, fontWeight: "600" },
  check: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: S.l },
  rowText: { flex: 1, color: C.text, fontSize: 16 },
  h1: { color: C.text, fontSize: 28, fontWeight: "800" },
  h2: { color: C.text, fontSize: 20, fontWeight: "800" },
  p: { color: C.dim, fontSize: 15, lineHeight: 22 },
  link: { color: C.primary, fontWeight: "700" },
});
