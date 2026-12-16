// Eigenes Profil: Beiträge, Gespeichert, Entdeckt (Entdecker-Bilanz), Statistik, Einstellungen
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { PostGrid } from "../../components/post-grid";
import { ProfileHeader } from "../../components/profile-header";
import { Btn, Empty, ErrorState, IconBtn, Loading, Notice, Screen } from "../../components/ui";
import { discoveredPostIds, NEEDED_SERVER_VERSION, postsByIds, savedPostIds, scoutStats, serverVersion, userPostIds, type Post, type ScoutStats } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { errText } from "../../lib/errors";
import { num } from "../../lib/format";
import { C, R } from "../../lib/theme";

type Tab = "beitraege" | "gespeichert" | "entdeckt";
const TAB_LABEL: Record<Tab, string> = { beitraege: "Beiträge", gespeichert: "Gespeichert", entdeckt: "Entdeckt" };

export default function Me() {
  const { profile, isOwner, refreshProfile } = useAuth();
  const [tab, setTab] = useState<Tab>("beitraege");
  const [mine, setMine] = useState<Post[] | null>(null);
  const [saved, setSaved] = useState<Post[] | null>(null);
  const [found, setFound] = useState<Post[] | null>(null);
  const [scout, setScout] = useState<ScoutStats | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    setErr(null);
    try {
      const v = await serverVersion();
      setVersion(v);
      const [a, b, c, st] = await Promise.all([userPostIds(profile.id), savedPostIds(), discoveredPostIds(), scoutStats()]);
      const [pa, pb, pc] = await Promise.all([postsByIds(a), postsByIds(b), postsByIds(c)]);
      setMine(pa);
      setSaved(pb);
      setFound(pc);
      setScout(st);
    } catch (e) {
      setErr(errText(e));
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!profile) return <Loading />;
  const list = tab === "beitraege" ? mine : tab === "gespeichert" ? saved : found;
  const tabs: Tab[] = version != null && version >= 2 ? ["beitraege", "gespeichert", "entdeckt"] : ["beitraege", "gespeichert"];
  const needsUpdate = isOwner && version != null && version < NEEDED_SERVER_VERSION;

  return (
    <Screen edges={["top"]} testID="me">
      <View style={s.top}>
        <IconBtn icon="stats-chart" label="Statistik" onPress={() => router.push("/statistik")} testID="me-stats" />
        <Text style={s.title}>@{profile.username}</Text>
        <IconBtn icon="settings-outline" label="Einstellungen" onPress={() => router.push("/einstellungen")} testID="me-settings" />
      </View>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={C.primary}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([refreshProfile(), load()]);
              setRefreshing(false);
            }}
          />
        }
      >
        <ProfileHeader p={profile} owner={isOwner} discoveries={scout?.discoveries} />
        <View style={{ flexDirection: "row", gap: 10, padding: 16, justifyContent: "center" }}>
          <Btn label="Profil bearbeiten" icon="create-outline" variant="secondary" small onPress={() => router.push("/profil-bearbeiten")} testID="me-edit" />
          {isOwner ? <Btn label="Admin" icon="shield-checkmark" small onPress={() => router.push("/admin")} testID="me-admin" /> : null}
        </View>
        {needsUpdate ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Notice
              kind="info"
              text="Server-Update nötig: Führe in Supabase die Dateien update-0.2-teil-1 bis teil-3 aus (Anleitung im README). Danach gibt es Umfragen, Entdecker und die Challenge der Woche."
              testID="me-update-needed"
            />
          </View>
        ) : null}
        <View style={s.tabs}>
          {tabs.map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} testID={`me-tab-${t}`}>
              {t === "entdeckt" ? <Ionicons name="star" size={13} color={tab === t ? C.gold : C.faint} style={{ marginRight: 4 }} /> : null}
              <Text style={[s.tabText, tab === t && { color: C.text }]}>{TAB_LABEL[t]}</Text>
            </Pressable>
          ))}
        </View>
        {tab === "entdeckt" && scout ? <ScoutCard st={scout} /> : null}
        {err ? (
          <ErrorState text={err} onRetry={load} />
        ) : !list ? (
          <Loading />
        ) : list.length === 0 ? (
          tab === "beitraege" ? (
            <Empty icon="videocam-outline" title="Noch keine Beiträge" text="Lade dein erstes Video oder Foto hoch – es wird sofort einer Testgruppe gezeigt." action={<Btn label="Hochladen" icon="add" onPress={() => router.navigate("/hochladen")} />} />
          ) : tab === "gespeichert" ? (
            <Empty icon="bookmark-outline" title="Nichts gespeichert" text="Tippe im Feed auf das Lesezeichen, um Beiträge hier zu sammeln." />
          ) : (
            <Empty icon="star-outline" title="Noch nichts entdeckt" text="Like neue Beiträge mit dem Hinweis „Neu · Testgruppe“. Schafft einer davon den Durchbruch, landet er hier." />
          )
        ) : (
          <PostGrid posts={list} />
        )}
      </ScrollView>
    </Screen>
  );
}

// Entdecker-Bilanz: Volltreffer, laufende Tipps, Trefferquote (nur echte Zahlen vom Server)
function ScoutCard({ st }: { st: ScoutStats }) {
  const quote = st.tips_done > 0 ? Math.min(100, Math.round((st.discoveries * 100) / st.tips_done)) : null;
  return (
    <View style={s.scout} testID="scout-card">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Ionicons name="star" size={18} color={C.gold} />
        <Text style={s.scoutTitle}>Deine Entdecker-Bilanz</Text>
      </View>
      <View style={{ flexDirection: "row", marginTop: 12 }}>
        <ScoutNum n={num(st.discoveries)} label="Volltreffer" testID="scout-hits" />
        <ScoutNum n={num(st.tips_open)} label="Tipps laufen" testID="scout-open" />
        <ScoutNum n={quote == null ? "–" : `${quote} %`} label="Trefferquote" testID="scout-quote" />
      </View>
      <Text style={s.scoutText}>
        Like Beiträge, solange sie neu in der Testgruppe sind. Schafft einer den Durchbruch, bekommst du einen Volltreffer.{" "}
        <Text style={{ color: C.primary, fontWeight: "700" }} onPress={() => router.push("/hilfe/so-funktioniert")} testID="scout-how">
          So funktioniert's
        </Text>
      </Text>
    </View>
  );
}

function ScoutNum({ n, label, testID }: { n: string; label: string; testID?: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={s.scoutNum} testID={testID}>
        {n}
      </Text>
      <Text style={s.scoutLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  scout: { margin: 16, marginBottom: 4, padding: 16, borderRadius: R.l, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: "#F5DFA6" },
  scoutTitle: { color: C.text, fontSize: 16, fontWeight: "800" },
  scoutNum: { color: C.text, fontSize: 22, fontWeight: "800" },
  scoutLabel: { color: C.goldText, fontSize: 12, fontWeight: "700", marginTop: 2 },
  scoutText: { color: C.dim, fontSize: 13, lineHeight: 19, marginTop: 12 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, height: 48 },
  title: { color: C.text, fontSize: 16, fontWeight: "800" },
  tabs: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, borderBottomWidth: 2, borderColor: "transparent" },
  tabOn: { borderColor: C.primary },
  tabText: { color: C.faint, fontWeight: "700" },
});
