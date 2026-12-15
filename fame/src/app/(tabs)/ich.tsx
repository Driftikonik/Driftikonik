// Eigenes Profil: Beiträge, Gespeichert, Statistik, Einstellungen
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { PostGrid } from "../../components/post-grid";
import { ProfileHeader } from "../../components/profile-header";
import { Btn, Empty, ErrorState, IconBtn, Loading, Screen } from "../../components/ui";
import { postsByIds, savedPostIds, userPostIds, type Post } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { errText } from "../../lib/errors";
import { C } from "../../lib/theme";

export default function Me() {
  const { profile, isOwner, refreshProfile } = useAuth();
  const [tab, setTab] = useState<"beitraege" | "gespeichert">("beitraege");
  const [mine, setMine] = useState<Post[] | null>(null);
  const [saved, setSaved] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    setErr(null);
    try {
      const [a, b] = await Promise.all([userPostIds(profile.id), savedPostIds()]);
      const [pa, pb] = await Promise.all([postsByIds(a), postsByIds(b)]);
      setMine(pa);
      setSaved(pb);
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
  const list = tab === "beitraege" ? mine : saved;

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
        <ProfileHeader p={profile} owner={isOwner} />
        <View style={{ flexDirection: "row", gap: 10, padding: 16, justifyContent: "center" }}>
          <Btn label="Profil bearbeiten" icon="create-outline" variant="secondary" small onPress={() => router.push("/profil-bearbeiten")} testID="me-edit" />
          {isOwner ? <Btn label="Admin" icon="shield-checkmark" small onPress={() => router.push("/admin")} testID="me-admin" /> : null}
        </View>
        <View style={s.tabs}>
          {(["beitraege", "gespeichert"] as const).map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} testID={`me-tab-${t}`}>
              <Text style={[s.tabText, tab === t && { color: C.text }]}>{t === "beitraege" ? "Meine Beiträge" : "Gespeichert"}</Text>
            </Pressable>
          ))}
        </View>
        {err ? (
          <ErrorState text={err} onRetry={load} />
        ) : !list ? (
          <Loading />
        ) : list.length === 0 ? (
          tab === "beitraege" ? (
            <Empty icon="videocam-outline" title="Noch keine Beiträge" text="Lade dein erstes Video oder Foto hoch – es wird sofort einer Testgruppe gezeigt." action={<Btn label="Hochladen" icon="add" onPress={() => router.push("/hochladen")} />} />
          ) : (
            <Empty icon="bookmark-outline" title="Nichts gespeichert" text="Tippe im Feed auf das Lesezeichen, um Beiträge hier zu sammeln." />
          )
        ) : (
          <PostGrid posts={list} />
        )}
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, height: 48 },
  title: { color: C.text, fontSize: 16, fontWeight: "800" },
  tabs: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderColor: "transparent" },
  tabOn: { borderColor: C.primary },
  tabText: { color: C.faint, fontWeight: "700" },
});
