// Challenge der Woche: Thema, Countdown, echte Teilnehmerzahl, Beiträge (Top / Neu)
// und nach dem Ende das Siegertreppchen (Platz 1–3, vom Server ausgewertet).
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { openPosts, PostGrid } from "../../components/post-grid";
import { Btn, Empty, ErrorState, Header, Loading, Screen } from "../../components/ui";
import { challengeInfo, challengePostIds, challengeWinners, postsByIds, type Challenge, type Post } from "../../lib/api";
import { errText } from "../../lib/errors";
import { num, timeLeft } from "../../lib/format";
import { publicUrl } from "../../lib/supabase";
import { C, R } from "../../lib/theme";

const MEDAL = ["", C.gold, "#A8B0BD", "#C98A4B"];

export default function ChallengeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = useState<Challenge | null | undefined>(undefined);
  const [sort, setSort] = useState<"top" | "neu">("top");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [winners, setWinners] = useState<{ place: number; post: Post }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    if (!id) return;
    setErr(null);
    try {
      const info = await challengeInfo(id);
      setC(info);
      if (!info) return;
      const [ids, w] = await Promise.all([challengePostIds(id, sort), info.running ? Promise.resolve([]) : challengeWinners(id)]);
      const [list, wp] = await Promise.all([postsByIds(ids), postsByIds(w.map((x) => x.post_id))]);
      setPosts(list);
      setWinners(
        w
          .map((x) => ({ place: x.place, post: wp.find((p) => p.id === x.post_id) }))
          .filter((x): x is { place: number; post: Post } => !!x.post)
          .sort((a, b) => a.place - b.place),
      );
    } catch (e) {
      setErr(errText(e));
    }
  }, [id, sort]);

  useEffect(() => {
    load();
  }, [load]);

  // Countdown jede halbe Minute auffrischen
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const title = c ? `#${c.hashtag}` : "Challenge";
  return (
    <Screen testID="challenge">
      <Header title={title} />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : c === undefined ? (
        <Loading />
      ) : c === null ? (
        <Empty icon="trophy-outline" title="Challenge nicht gefunden" text="Vielleicht wurde sie gelöscht oder der Link ist falsch." />
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={C.primary}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
        >
          <View style={s.card} testID="challenge-card">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="trophy" size={18} color={C.goldText} />
              <Text style={s.kicker}>Challenge der Woche</Text>
            </View>
            <Text style={s.title}>{c.title}</Text>
            {c.description ? <Text style={s.desc}>{c.description}</Text> : null}
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
              <View style={[s.state, !c.running && { backgroundColor: C.card2 }]}>
                <Text style={[s.stateText, !c.running && { color: C.dim }]} testID="challenge-time">
                  {c.running ? timeLeft(c.ends_at) : "Beendet"}
                </Text>
              </View>
              <Text style={s.meta} testID="challenge-entries">
                {c.entries === 1 ? "1 Beitrag" : `${num(c.entries)} Beiträge`}
                {c.my_entries > 0 ? ` · davon ${c.my_entries} von dir` : ""}
              </Text>
            </View>
            {c.running ? (
              <Btn
                label={c.my_entries > 0 ? "Noch einen Beitrag hochladen" : `Mitmachen mit #${c.hashtag}`}
                icon="add"
                onPress={() => {
                  // Zurück zum vorhandenen Tab-Bereich und dort „Hochladen“ öffnen (keinen zweiten Tab-Bereich stapeln)
                  if (router.canDismiss()) router.dismissTo("/hochladen");
                  else router.replace("/hochladen");
                }}
                style={{ marginTop: 14 }}
                testID="challenge-join"
              />
            ) : null}
            <Text style={s.rules}>
              Mitmachen: Beitrag mit #{c.hashtag} in der Beschreibung hochladen, solange die Challenge läuft. Am Ende kommen die 3 besten Beiträge aufs Treppchen – pro Person ein Platz, mindestens 3 Aufrufe.
            </Text>
          </View>

          {!c.running ? (
            winners.length ? (
              <View style={s.podium} testID="challenge-podium">
                {[2, 1, 3].map((place) => {
                  const w = winners.find((x) => x.place === place);
                  if (!w) return <View key={place} style={{ flex: 1 }} />;
                  const img = publicUrl("medien", w.post.kind === "foto" ? w.post.media_path : w.post.thumb_path);
                  const ids = winners.map((x) => x.post.id);
                  return (
                    <Pressable key={place} style={{ flex: 1, alignItems: "center" }} onPress={() => openPosts(ids, ids.indexOf(w.post.id))} testID={`podium-${place}`}>
                      <View style={[s.medal, { backgroundColor: MEDAL[place] }]}>
                        <Text style={s.medalText}>{place}</Text>
                      </View>
                      <View style={[s.pthumb, { height: place === 1 ? 150 : 120 }]}>{img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
                      <Text style={s.pname} numberOfLines={1}>
                        @{w.post.username}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={[s.rules, { marginHorizontal: 16 }]}>Kein Beitrag hatte genug Aufrufe für das Treppchen.</Text>
            )
          ) : null}

          <View style={s.tabs}>
            {(["top", "neu"] as const).map((t) => (
              <Pressable key={t} onPress={() => setSort(t)} style={[s.tab, sort === t && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: sort === t }} testID={`challenge-tab-${t}`}>
                <Text style={[s.tabText, sort === t && { color: C.text }]}>{t === "top" ? "Beste" : "Neueste"}</Text>
              </Pressable>
            ))}
          </View>
          {!posts ? (
            <Loading />
          ) : posts.length === 0 ? (
            <Empty icon="trophy-outline" title="Noch keine Beiträge" text={c.running ? `Sei die erste Person mit #${c.hashtag}!` : "Bei dieser Challenge hat niemand mitgemacht."} />
          ) : (
            <PostGrid posts={posts} />
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { margin: 16, padding: 18, borderRadius: R.l, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: "#F5DFA6" },
  kicker: { color: C.goldText, fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  state: { backgroundColor: C.primary, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stateText: { color: C.onPrimary, fontSize: 12, fontWeight: "800" },
  title: { color: C.text, fontSize: 22, fontWeight: "900", marginTop: 10 },
  desc: { color: C.text, fontSize: 15, lineHeight: 22, marginTop: 6 },
  meta: { color: C.goldText, fontSize: 14, fontWeight: "800" },
  rules: { color: C.dim, fontSize: 13, lineHeight: 19, marginTop: 12 },
  podium: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 16, marginBottom: 8 },
  medal: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginBottom: -12, zIndex: 1, borderWidth: 2, borderColor: C.bg },
  medalText: { color: C.text, fontWeight: "900" },
  pthumb: { width: "100%", borderRadius: R.m, backgroundColor: C.card2, overflow: "hidden" },
  pname: { color: C.text, fontSize: 13, fontWeight: "700", marginTop: 6 },
  tabs: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, marginTop: 8 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderColor: "transparent" },
  tabOn: { borderColor: C.primary },
  tabText: { color: C.faint, fontWeight: "700" },
});
