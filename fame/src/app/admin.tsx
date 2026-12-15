// Admin-Bereich – nur für das Besitzer-Konto. Kein eingebautes Passwort:
// Der Server prüft bei JEDEM Aufruf, ob das angemeldete Konto in app_owner eingetragen ist.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFeedback } from "../components/feedback";
import { OwnerBadge } from "../components/people";
import { Btn, Empty, ErrorState, Header, Loading, Screen } from "../components/ui";
import * as A from "../lib/admin";
import { REPORT_REASONS } from "../lib/api";
import { useAuth } from "../lib/auth";
import { errText } from "../lib/errors";
import { ago, num } from "../lib/format";
import { publicUrl } from "../lib/supabase";
import { C, R } from "../lib/theme";

type Sec = "uebersicht" | "meldungen" | "nutzer" | "beitraege" | "kommentare" | "protokoll";
const SECS: { id: Sec; label: string }[] = [
  { id: "uebersicht", label: "Übersicht" },
  { id: "meldungen", label: "Meldungen" },
  { id: "nutzer", label: "Nutzer" },
  { id: "beitraege", label: "Beiträge" },
  { id: "kommentare", label: "Kommentare" },
  { id: "protokoll", label: "Protokoll" },
];
const reasonLabel = (r: string) => REPORT_REASONS.find((x) => x.id === r)?.label ?? r;

function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    setErr(null);
    try {
      setData(await fn());
    } catch (e) {
      setErr(errText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    load();
  }, [load]);
  return { data, err, load };
}

// Gemeinsame Admin-Aktionen mit Bestätigung und Grund
function useActions(reload: () => void) {
  const { confirm, toast } = useFeedback();
  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      toast(ok);
      reload();
    } catch (e) {
      toast(errText(e));
    }
  };
  return {
    removePost: async (id: string) => {
      const r = await confirm({
        title: "Beitrag entfernen?",
        text: "Der Beitrag verschwindet sofort für alle.",
        confirm: "Entfernen",
        danger: true,
        input: { placeholder: "Grund (Pflicht)", required: true },
        checkbox: { label: "Datei endgültig löschen (empfohlen; dann ist Wiederherstellen nicht möglich)", initial: true },
      });
      if (r.ok) run(() => A.removePost(id, r.text, r.checked), "Beitrag entfernt");
    },
    restorePost: async (id: string) => {
      const r = await confirm({ title: "Beitrag wiederherstellen?", confirm: "Wiederherstellen" });
      if (r.ok) run(() => A.restorePost(id), "Wiederhergestellt");
    },
    removeComment: async (id: string) => {
      const r = await confirm({ title: "Kommentar entfernen?", confirm: "Entfernen", danger: true, input: { placeholder: "Grund (Pflicht)", required: true } });
      if (r.ok) run(() => A.removeComment(id, r.text), "Kommentar entfernt");
    },
    ban: async (id: string, username: string) => {
      const r = await confirm({ title: `@${username} sperren?`, text: "Das Konto wird sofort abgemeldet und kann sich nicht mehr anmelden. Beiträge werden ausgeblendet.", confirm: "Sperren", danger: true, input: { placeholder: "Grund (Pflicht)", required: true } });
      if (r.ok) run(() => A.banUser(id, r.text), "Konto gesperrt");
    },
    unban: async (id: string, username: string) => {
      const r = await confirm({ title: `@${username} entsperren?`, confirm: "Entsperren" });
      if (r.ok) run(() => A.unbanUser(id), "Konto entsperrt");
    },
    setReport: (id: string, status: "erledigt" | "abgelehnt" | "offen") => run(() => A.setReport(id, status), status === "abgelehnt" ? "Meldung abgelehnt" : status === "offen" ? "Wieder geöffnet" : "Erledigt"),
  };
}

function Media({ kind, media, thumb }: { kind: string | null; media: string | null; thumb: string | null }) {
  const img = publicUrl("medien", kind === "foto" ? media : thumb);
  const url = publicUrl("medien", media);
  return (
    <Pressable onPress={() => url && Linking.openURL(url)} accessibilityLabel="Datei öffnen" style={s.media}>
      {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="document-outline" size={20} color={C.faint} />}
      {kind === "video" ? <Ionicons name="play" size={18} color="#fff" /> : null}
    </Pressable>
  );
}

function Overview({ go }: { go: (s: Sec) => void }) {
  const { data, err, load } = useLoad(A.overview, []);
  if (err) return <ErrorState text={err} onRetry={load} />;
  if (!data) return <Loading />;
  const tiles: [string, number, Sec, string?][] = [
    ["Offene Meldungen", data.open_reports, "meldungen", data.open_reports ? C.warn : undefined],
    ["Davon dringend", data.priority_reports, "meldungen", data.priority_reports ? C.danger : undefined],
    ["Nutzer", data.users, "nutzer"],
    ["Gesperrt", data.banned, "nutzer"],
    ["Aktive Beiträge", data.posts, "beitraege"],
    ["Entfernte Beiträge", data.removed_posts, "beitraege"],
    ["Kommentare", data.comments, "kommentare"],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {tiles.map(([label, n, sec, color]) => (
          <Pressable key={label} onPress={() => go(sec)} style={[s.tile, color ? { borderColor: color } : null]} testID={`admin-tile-${sec}`}>
            <Text style={[s.tileN, color ? { color } : null]}>{num(n)}</Text>
            <Text style={s.tileL}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[s.small, { marginTop: 10 }]}>Jede Admin-Aktion wird mit Zeit und Grund im Protokoll gespeichert.</Text>
    </ScrollView>
  );
}

function Reports() {
  const [status, setStatus] = useState<"offen" | "alle">("offen");
  const { data, err, load } = useLoad(() => A.reports(status), [status]);
  const act = useActions(load);
  return (
    <View style={{ flex: 1 }}>
      <Filter value={status} options={[["offen", "Offen"], ["alle", "Alle"]]} onChange={(v) => setStatus(v as "offen" | "alle")} />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(r) => r.id}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}
          ListEmptyComponent={<Empty icon="checkmark-done-outline" title="Keine Meldungen" text="Alles erledigt." />}
          renderItem={({ item: r }) => (
            <View style={[s.card, r.priority && { borderColor: C.danger }]} testID="admin-report">
              <View style={s.rowBetween}>
                <Text style={[s.badge, { color: r.priority ? C.danger : C.warn }]}>
                  {r.priority ? "DRINGEND · " : ""}
                  {reasonLabel(r.reason)}
                </Text>
                <Text style={s.small}>{ago(r.created_at)}</Text>
              </View>
              <Text style={s.small}>
                {r.target_type === "beitrag" ? "Beitrag" : r.target_type === "kommentar" ? "Kommentar" : "Konto"}{" "}
                {r.target_username ? `von @${r.target_username}` : "(inzwischen gelöscht)"}
                {r.target_banned ? " (gesperrt)" : ""} · gemeldet von @{r.reporter_username} · Status: {r.status}
              </Text>
              {r.details ? <Text style={s.body}>„{r.details}“</Text> : null}
              {r.post_id ? (
                <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
                  <Media kind={r.post_kind} media={r.post_media_path} thumb={r.post_thumb_path} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.body} numberOfLines={3}>
                      {r.post_caption || "(ohne Beschreibung)"}
                    </Text>
                    <Text style={s.small}>Beitrag: {r.post_status}</Text>
                  </View>
                </View>
              ) : null}
              {r.comment_id ? (
                <Text style={[s.body, { marginTop: 6 }]}>
                  Kommentar: „{r.comment_body}“ ({r.comment_status})
                </Text>
              ) : null}
              <View style={s.actions}>
                {r.post_id && r.post_status === "aktiv" ? <Btn label="Beitrag entfernen" small variant="danger" onPress={() => act.removePost(r.post_id!)} testID="admin-remove-post" /> : null}
                {r.comment_id && r.comment_status === "aktiv" ? <Btn label="Kommentar entfernen" small variant="danger" onPress={() => act.removeComment(r.comment_id!)} testID="admin-remove-comment" /> : null}
                {r.user_id && !r.target_banned ? <Btn label="Konto sperren" small variant="danger" onPress={() => act.ban(r.user_id!, r.target_username ?? "")} testID="admin-ban" /> : null}
                {r.status === "offen" ? (
                  <>
                    <Btn label="Erledigt" small variant="secondary" onPress={() => act.setReport(r.id, "erledigt")} testID="admin-report-done" />
                    <Btn label="Ablehnen" small variant="ghost" onPress={() => act.setReport(r.id, "abgelehnt")} testID="admin-report-reject" />
                  </>
                ) : (
                  <Btn label="Wieder öffnen" small variant="ghost" onPress={() => act.setReport(r.id, "offen")} />
                )}
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

function Users() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 350);
    return () => clearTimeout(t);
  }, [q]);
  const { data, err, load } = useLoad(() => A.users(term), [term]);
  const act = useActions(load);
  return (
    <View style={{ flex: 1 }}>
      <TextInput value={q} onChangeText={setQ} placeholder="Name, @nutzer oder E-Mail suchen" placeholderTextColor={C.faint} style={s.search} autoCapitalize="none" testID="admin-user-search" />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(u) => u.id}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}
          ListEmptyComponent={<Empty icon="people-outline" title="Keine Nutzer gefunden" />}
          renderItem={({ item: u }) => (
            <View style={[s.card, u.banned_at && { borderColor: C.danger }]} testID="admin-user">
              <View style={s.rowBetween}>
                <Pressable onPress={() => router.push(`/nutzer/${u.username}`)} style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
                  <Text style={s.title}>
                    {u.display_name} <Text style={s.small}>@{u.username}</Text>
                  </Text>
                  {u.is_owner ? <OwnerBadge size={14} /> : null}
                </Pressable>
                <Text style={s.small}>{ago(u.created_at)}</Text>
              </View>
              <Text style={s.small}>{u.email}</Text>
              <Text style={s.small}>
                {num(u.post_count)} Beiträge · {num(u.follower_count)} Follower · {num(u.open_reports)} offene Meldungen
              </Text>
              {u.banned_at ? <Text style={[s.small, { color: C.danger }]}>Gesperrt {ago(u.banned_at)}: {u.ban_reason}</Text> : null}
              {!u.is_owner ? (
                <View style={s.actions}>
                  {u.banned_at ? (
                    <Btn label="Entsperren" small variant="secondary" onPress={() => act.unban(u.id, u.username)} testID="admin-unban" />
                  ) : (
                    <Btn label="Sperren" small variant="danger" onPress={() => act.ban(u.id, u.username)} testID="admin-ban-user" />
                  )}
                </View>
              ) : null}
            </View>
          )}
        />
      )}
    </View>
  );
}

function Posts() {
  const [status, setStatus] = useState<"alle" | "aktiv" | "entfernt">("alle");
  const { data, err, load } = useLoad(() => A.posts(status), [status]);
  const act = useActions(load);
  return (
    <View style={{ flex: 1 }}>
      <Filter value={status} options={[["alle", "Alle"], ["aktiv", "Aktiv"], ["entfernt", "Entfernt"]]} onChange={(v) => setStatus(v as typeof status)} />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(p) => p.id}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}
          ListEmptyComponent={<Empty icon="images-outline" title="Keine Beiträge" />}
          renderItem={({ item: p }) => (
            <View style={[s.card, { flexDirection: "row", gap: 10 }]} testID="admin-post">
              <Media kind={p.kind} media={p.media_path} thumb={p.thumb_path} />
              <View style={{ flex: 1 }}>
                <Text style={s.title}>@{p.username}</Text>
                <Text style={s.body} numberOfLines={2}>
                  {p.caption || "(ohne Beschreibung)"}
                </Text>
                <Text style={s.small}>
                  {ago(p.created_at)} · {num(p.view_count)} Aufrufe · {num(p.like_count)} Likes · {num(p.open_reports)} Meldungen
                </Text>
                {p.status === "entfernt" ? <Text style={[s.small, { color: C.danger }]}>Entfernt: {p.removed_reason}</Text> : null}
                <View style={s.actions}>
                  {p.status === "aktiv" ? (
                    <Btn label="Entfernen" small variant="danger" onPress={() => act.removePost(p.id)} testID="admin-post-remove" />
                  ) : (
                    <Btn label="Wiederherstellen" small variant="secondary" onPress={() => act.restorePost(p.id)} testID="admin-post-restore" />
                  )}
                  <Btn label="Autor sperren" small variant="ghost" onPress={() => act.ban(p.author_id, p.username)} />
                </View>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

function Comments() {
  const { data, err, load } = useLoad(A.commentsList, []);
  const act = useActions(load);
  if (err) return <ErrorState text={err} onRetry={load} />;
  if (!data) return <Loading />;
  return (
    <FlatList
      data={data}
      keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}
      ListEmptyComponent={<Empty icon="chatbubbles-outline" title="Keine Kommentare" />}
      renderItem={({ item: c }) => (
        <View style={s.card} testID="admin-comment">
          <View style={s.rowBetween}>
            <Text style={s.title}>@{c.username}</Text>
            <Text style={s.small}>{ago(c.created_at)}</Text>
          </View>
          <Text style={s.body}>{c.body}</Text>
          <Text style={s.small}>
            Status: {c.status} · {num(c.open_reports)} Meldungen
          </Text>
          <View style={s.actions}>
            <Btn label="Beitrag öffnen" small variant="ghost" onPress={() => router.push({ pathname: "/beitrag/[id]", params: { id: c.post_id } })} />
            {c.status === "aktiv" ? <Btn label="Entfernen" small variant="danger" onPress={() => act.removeComment(c.id)} testID="admin-comment-remove" /> : null}
            <Btn label="Autor sperren" small variant="ghost" onPress={() => act.ban(c.author_id, c.username)} />
          </View>
        </View>
      )}
    />
  );
}

function Log() {
  const { data, err, load } = useLoad(A.logList, []);
  if (err) return <ErrorState text={err} onRetry={load} />;
  if (!data) return <Loading />;
  return (
    <FlatList
      data={data}
      keyExtractor={(l) => String(l.id)}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}
      ListEmptyComponent={<Empty icon="list-outline" title="Noch keine Admin-Aktionen" />}
      renderItem={({ item: l }) => (
        <View style={s.card} testID="admin-log">
          <View style={s.rowBetween}>
            <Text style={s.title}>{A.ACTION_LABEL[l.action] ?? l.action}</Text>
            <Text style={s.small}>{new Date(l.created_at).toLocaleString("de-DE")}</Text>
          </View>
          <Text style={s.small}>
            {l.target_type ?? ""} {l.target_id ?? ""}
          </Text>
          {detailsText(l.details) ? <Text style={s.small}>{detailsText(l.details)}</Text> : null}
        </View>
      )}
    />
  );
}

function Filter({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, padding: 12 }}>
      {options.map(([v, l]) => (
        <Pressable key={v} onPress={() => onChange(v)} style={[s.chip, value === v && { backgroundColor: C.primary }]} testID={`admin-filter-${v}`}>
          <Text style={{ color: value === v ? C.onPrimary : C.text, fontWeight: "700" }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Admin() {
  const { isOwner } = useAuth();
  const [sec, setSec] = useState<Sec>("uebersicht");
  if (!isOwner) {
    return (
      <Screen>
        <Header title="Admin" />
        <Empty icon="lock-closed-outline" title="Kein Zugriff" text="Dieser Bereich ist nur für den Besitzer der App." />
      </Screen>
    );
  }
  return (
    <Screen testID="admin">
      <Header title="Admin-Bereich" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
        {SECS.map((x) => (
          <Pressable key={x.id} onPress={() => setSec(x.id)} style={[s.tab, sec === x.id && s.tabOn]} testID={`admin-sec-${x.id}`}>
            <Text style={[s.tabText, sec === x.id && { color: C.onPrimary }]}>{x.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flex: 1 }}>
        {sec === "uebersicht" ? <Overview go={setSec} /> : sec === "meldungen" ? <Reports /> : sec === "nutzer" ? <Users /> : sec === "beitraege" ? <Posts /> : sec === "kommentare" ? <Comments /> : <Log />}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: C.card },
  tabOn: { backgroundColor: C.primary },
  tabText: { color: C.text, fontWeight: "700" },
  tile: { width: "47%", flexGrow: 1, backgroundColor: C.card, borderRadius: R.m, padding: 14, borderWidth: 1, borderColor: C.line },
  tileN: { color: C.text, fontSize: 24, fontWeight: "800" },
  tileL: { color: C.dim, fontSize: 12, marginTop: 2 },
  card: { backgroundColor: C.card, borderRadius: R.m, padding: 12, marginHorizontal: 12, marginBottom: 10, borderWidth: 1, borderColor: C.line },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  badge: { fontWeight: "800", fontSize: 13, flexShrink: 1 },
  title: { color: C.text, fontWeight: "800", fontSize: 15 },
  body: { color: C.text, fontSize: 14, lineHeight: 20, marginTop: 4 },
  small: { color: C.dim, fontSize: 12, marginTop: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  media: { width: 60, height: 96, borderRadius: 8, backgroundColor: C.card2, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  search: { margin: 12, backgroundColor: C.card, color: C.text, borderRadius: R.m, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, minHeight: 46 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: C.card },
});

// Protokoll-Details lesbar machen (statt roher Technik-Daten)
function detailsText(d: Record<string, unknown> | null | undefined): string {
  if (!d) return "";
  const parts: string[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (k === "grund") parts.push(`Grund: ${String(v)}`);
    else if (k === "pfade" && Array.isArray(v)) parts.push(`${v.length} ${v.length === 1 ? "Datei" : "Dateien"} gelöscht`);
    else parts.push(`${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  }
  return parts.join(" · ");
}
