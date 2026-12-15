// Untere Fenster: Kommentare und Melden
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addComment, comments as loadComments, deleteComment, REPORT_REASONS, report, type Comment, type ReportReason } from "../lib/api";
import { errText } from "../lib/errors";
import { ago } from "../lib/format";
import { C, R, S } from "../lib/theme";
import { ListReset } from "./list-reset";
import { useFeedback } from "./feedback";
import { Avatar, Name } from "./people";
import { Btn, Notice } from "./ui";

export function Sheet({ visible, onClose, title, children, tall, testID }: { visible: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean; testID?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <ListReset>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Schließen" />
        <View style={[s.sheet, tall && { height: "75%" }, { paddingBottom: Math.max(insets.bottom, 12) }]} testID={testID}>
          <View style={s.head}>
            <Text style={s.title}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Schließen" testID="sheet-close">
              <Ionicons name="close" size={26} color={C.text} />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
      </ListReset>
    </Modal>
  );
}

// Abstand zwischen Kommentaren (funktioniert überall gleich, auch im Browser)
const Gap = () => <View style={{ height: S.l }} />;

export function CommentsSheet({ postId, visible, onClose, onCount }: { postId: string; visible: boolean; onClose: () => void; onCount: (delta: number) => void }) {
  const { confirm, toast } = useFeedback();
  const [list, setList] = useState<Comment[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      setList(await loadComments(postId));
    } catch (e) {
      setErr(errText(e));
    }
  }, [postId]);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      await addComment(postId, body);
      setText("");
      onCount(1);
      await load();
    } catch (e) {
      toast(errText(e));
    } finally {
      setSending(false);
    }
  };

  const remove = async (c: Comment) => {
    const r = await confirm({ title: "Kommentar löschen?", text: "Das kann nicht rückgängig gemacht werden.", confirm: "Löschen", danger: true });
    if (!r.ok) return;
    try {
      await deleteComment(c.id);
      onCount(-1);
      setList((l) => (l ? l.filter((x) => x.id !== c.id) : l));
      toast("Kommentar gelöscht");
    } catch (e) {
      toast(errText(e));
    }
  };

  const openProfile = (username: string) => {
    onClose();
    router.push(`/nutzer/${username}`);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={list ? `${list.length} Kommentar${list.length === 1 ? "" : "e"}` : "Kommentare"} tall testID="comments-sheet">
      {err ? (
        <View style={{ padding: S.l }}>
          <Notice text={err} />
          <Btn label="Nochmal versuchen" variant="secondary" small onPress={load} />
        </View>
      ) : !list ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          testID="comments-list"
          data={list}
          keyExtractor={(c) => c.id}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: S.l }}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={<Text style={s.empty}>Noch keine Kommentare. Schreib den ersten!</Text>}
          renderItem={({ item }) => (
            <View style={s.comment} testID="comment">
              <Pressable onPress={() => openProfile(item.username)}>
                <Avatar path={item.avatar_path} name={item.display_name} size={34} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Pressable onPress={() => openProfile(item.username)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Name name={item.display_name} owner={item.author_is_owner} size={14} />
                  <Text style={s.meta}>· {ago(item.created_at)}</Text>
                </Pressable>
                <Text style={s.body}>{item.body}</Text>
              </View>
              {item.is_mine ? (
                <Pressable onPress={() => remove(item)} hitSlop={10} accessibilityLabel="Kommentar löschen" testID="comment-delete">
                  <Ionicons name="trash-outline" size={18} color={C.dim} />
                </Pressable>
              ) : (
                <Pressable onPress={() => setReportId(item.id)} hitSlop={10} accessibilityLabel="Kommentar melden" testID="comment-report">
                  <Ionicons name="flag-outline" size={18} color={C.dim} />
                </Pressable>
              )}
            </View>
          )}
        />
      )}
      <View style={s.inputRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Kommentar schreiben …"
          placeholderTextColor={C.faint}
          style={s.input}
          maxLength={300}
          multiline
          testID="comment-input"
          accessibilityLabel="Kommentar schreiben"
        />
        <Pressable onPress={send} disabled={!text.trim() || sending} style={[s.send, (!text.trim() || sending) && { opacity: 0.4 }]} accessibilityLabel="Senden" testID="comment-send">
          {sending ? <ActivityIndicator color={C.onPrimary} /> : <Ionicons name="arrow-up" size={22} color={C.onPrimary} />}
        </Pressable>
      </View>
      {reportId ? <ReportSheet visible target={{ type: "kommentar", commentId: reportId }} onClose={() => setReportId(null)} /> : null}
    </Sheet>
  );
}

type Target = { type: "beitrag"; postId: string } | { type: "kommentar"; commentId: string } | { type: "nutzer"; userId: string };

export function ReportSheet({ visible, target, onClose }: { visible: boolean; target: Target; onClose: () => void }) {
  const { toast } = useFeedback();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const what = target.type === "beitrag" ? "Beitrag" : target.type === "kommentar" ? "Kommentar" : "Konto";

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setErr(null);
    try {
      await report(target, reason, details);
      toast("Danke! Deine Meldung wird geprüft.");
      onClose();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`${what} melden`} tall testID="report-sheet">
      <FlatList
        testID="report-list"
        data={REPORT_REASONS}
        keyExtractor={(r) => r.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: S.l }}
        ListHeaderComponent={<Text style={[s.meta, { marginBottom: 10, fontSize: 14 }]}>Warum meldest du {target.type === "nutzer" ? "dieses" : "diesen"} {what}? Deine Meldung ist anonym.</Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => setReason(item.id)} style={[s.reason, reason === item.id && { borderColor: C.primary }]} accessibilityRole="radio" accessibilityState={{ checked: reason === item.id }} testID={`reason-${item.id}`}>
            <Ionicons name={reason === item.id ? "radio-button-on" : "radio-button-off"} size={20} color={reason === item.id ? C.primary : C.dim} />
            <View style={{ flex: 1 }}>
              <Text style={s.body}>{item.label}</Text>
              {item.hint ? <Text style={s.meta}>{item.hint}</Text> : null}
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <TextInput value={details} onChangeText={setDetails} placeholder="Weitere Hinweise (optional)" placeholderTextColor={C.faint} style={[s.input, { flex: 0, minHeight: 70, marginTop: 8 }]} maxLength={500} multiline testID="report-details" />
        }
      />
      {/* Fest unten, damit der Knopf auch auf kleinen Handys ohne Scrollen sichtbar ist */}
      <View style={s.footer}>
        <Notice text={err} />
        <Btn label="Meldung senden" icon="flag" variant="danger" onPress={send} disabled={!reason} loading={busy} testID="report-send" />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: C.overlay },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: R.l, borderTopRightRadius: R.l, maxHeight: "85%" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: S.l, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  title: { color: C.text, fontSize: 16, fontWeight: "800" },
  empty: { color: C.dim, textAlign: "center", marginTop: 40 },
  comment: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  meta: { color: C.faint, fontSize: 12 },
  body: { color: C.text, fontSize: 15, lineHeight: 21, marginTop: 2 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: S.l, paddingTop: S.s, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  input: { flex: 1, backgroundColor: C.bg, color: C.text, borderRadius: R.m, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, maxHeight: 110 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  footer: { paddingHorizontal: S.l, paddingTop: S.m, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  reason: { flexDirection: "row", gap: 12, alignItems: "center", padding: 14, borderRadius: R.m, borderWidth: 1, borderColor: C.line, marginBottom: 8, backgroundColor: C.bg },
});
