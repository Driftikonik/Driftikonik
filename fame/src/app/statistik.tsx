// Creator-Statistik: echte Zahlen aus der Datenbank, nur für das eigene Konto
import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { openPosts } from "../components/post-grid";
import { Empty, ErrorState, Header, Loading, Screen } from "../components/ui";
import { myPostStats, myStats, type PostStat, type Stats } from "../lib/api";
import { errText } from "../lib/errors";
import { ago, duration, num, pct } from "../lib/format";
import { publicUrl } from "../lib/supabase";
import { C, R } from "../lib/theme";

const STAGE = [30, 150, 600, 2500, 10000];

function distributionText(p: PostStat): { label: string; color: string; text: string } {
  if (p.status === "entfernt") return { label: "Entfernt", color: C.danger, text: "Dieser Beitrag wurde wegen eines Regelverstoßes entfernt." };
  if (p.verteilung === "test") {
    const target = STAGE[Math.min(p.stage, STAGE.length - 1)];
    return { label: "Testgruppe", color: C.violet, text: `Wird gerade ${num(target)} Personen gezeigt (${num(p.view_count)} ${p.view_count === 1 ? "hat" : "haben"} ihn gesehen).` };
  }
  if (p.verteilung === "wachsend") return { label: `Wächst · Stufe ${p.stage + 1}`, color: C.ok, text: "Kam gut an und wird jetzt mehr Leuten gezeigt." };
  return { label: "Ruht", color: C.faint, text: "Wird gerade seltener gezeigt. Deinem Konto schadet das nicht – der nächste Beitrag startet wieder neu mit einer Testgruppe." };
}

export default function StatsScreen() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [posts, setPosts] = useState<PostStat[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const [a, b] = await Promise.all([myStats(), myPostStats()]);
      setStats(a);
      setPosts(b);
    } catch (e) {
      setErr(errText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const tip = (() => {
    if (!stats || !posts) return null;
    if (posts.length === 0) return "Lade deinen ersten Beitrag hoch. Er wird sofort einer Testgruppe gezeigt.";
    const videos = posts.filter((p) => p.kind === "video" && p.view_count >= 10);
    const rate = videos.length ? videos.reduce((s, p) => s + p.complete_count / Math.max(1, p.view_count), 0) / videos.length : null;
    if (rate !== null && rate < 0.3) return "Viele schauen deine Videos nicht bis zum Ende. Tipp: Die ersten 2 Sekunden entscheiden – starte direkt mit dem Spannendsten und halte Videos eher kurz.";
    if (stats.views > 50 && stats.likes / Math.max(1, stats.views) < 0.03) return "Tipp: Stelle in der Beschreibung eine Frage – so kommen mehr Kommentare und Likes.";
    return "Regelmäßig posten hilft: Jeder neue Beitrag bekommt eine eigene Testgruppe – unabhängig davon, wie die vorherigen liefen.";
  })();

  return (
    <Screen testID="stats">
      <Header title="Statistik" />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !stats || !posts ? (
        <Loading />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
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
          <View style={s.grid}>
            <Tile label="Aufrufe" value={num(stats.views)} testID="stat-views" />
            <Tile label="Zu Ende geschaut" value={pct(stats.completes, stats.views)} />
            <Tile label="Likes" value={num(stats.likes)} testID="stat-likes" />
            <Tile label="Kommentare" value={num(stats.comments)} />
            <Tile label="Geteilt" value={num(stats.shares)} />
            <Tile label="Gespeichert" value={num(stats.saves)} />
            <Tile label="Follower" value={num(stats.followers)} />
            <Tile label="Neue Follower (7 Tage)" value={"+" + num(stats.new_followers_7d)} />
          </View>
          {tip ? (
            <View style={s.tip}>
              <Text style={s.tipTitle}>💡 Tipp</Text>
              <Text style={s.tipText}>{tip}</Text>
            </View>
          ) : null}
          <Text style={s.h}>Deine Beiträge</Text>
          {posts.length === 0 ? (
            <Empty icon="bar-chart-outline" title="Noch keine Beiträge" />
          ) : (
            posts.map((p) => {
              const d = distributionText(p);
              const img = publicUrl("medien", p.kind === "foto" ? p.media_path : p.thumb_path);
              return (
                <Pressable key={p.id} style={s.post} onPress={() => p.status === "aktiv" && openPosts([p.id], 0)} testID="stat-post">
                  {img ? <Image source={{ uri: img }} style={s.thumb} contentFit="cover" /> : <View style={s.thumb} />}
                  <View style={{ flex: 1 }}>
                    <Text style={s.cap} numberOfLines={1}>
                      {p.caption || (p.kind === "video" ? "Video" : "Foto")}
                    </Text>
                    <Text style={s.small}>{ago(p.created_at)}</Text>
                    <View style={[s.pill, { borderColor: d.color }]}>
                      <Text style={[s.pillText, { color: d.color }]}>{d.label}</Text>
                    </View>
                    <Text style={s.small}>{d.text}</Text>
                    {p.status === "aktiv" && p.verteilung !== "ruhend" && p.stage < STAGE.length ? <StageBar views={p.view_count} target={STAGE[Math.min(p.stage, STAGE.length - 1)]} color={d.color} test={p.verteilung === "test"} /> : null}
                    <Text style={[s.small, { marginTop: 6, color: C.text }]}>
                      👁 {num(p.view_count)} · ❤ {num(p.like_count)} · 💬 {num(p.comment_count)} · ↗ {num(p.share_count)} · 🔖 {num(p.save_count)}
                    </Text>
                    {p.kind === "video" ? (
                      <Text style={s.small}>
                        Zu Ende geschaut: {pct(p.complete_count, p.view_count)} · Ø Zuschauzeit {p.avg_watch_ms ? duration(p.avg_watch_ms) : "–"} von {duration(p.duration_ms)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

// Fortschritt bis zur nächsten Auswertung (echte Aufrufe / Ziel der Stufe)
function StageBar({ views, target, color, test }: { views: number; target: number; color: string; test: boolean }) {
  const f = Math.max(0, Math.min(1, views / Math.max(1, target)));
  return (
    <View style={{ marginTop: 8 }} testID="stage-bar">
      <View style={s.barBg}>
        <View style={[s.barFill, { width: `${Math.round(f * 100)}%`, backgroundColor: color }]} />
      </View>
      <Text style={s.small}>
        {num(Math.min(views, target))} von {num(target)} Aufrufen {test ? "bis zur Auswertung der Testgruppe" : "bis zur nächsten Stufe"}
      </Text>
    </View>
  );
}

function Tile({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={s.tile}>
      <Text style={s.tileValue} testID={testID}>
        {value}
      </Text>
      <Text style={s.tileLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, backgroundColor: C.card, borderRadius: R.m, padding: 14, borderWidth: 1, borderColor: C.line },
  tileValue: { color: C.text, fontSize: 22, fontWeight: "800" },
  tileLabel: { color: C.dim, fontSize: 12, marginTop: 2 },
  tip: { backgroundColor: C.card, borderRadius: R.m, padding: 14, marginTop: 16, borderLeftWidth: 3, borderLeftColor: C.primary },
  tipTitle: { color: C.text, fontWeight: "800", marginBottom: 4 },
  tipText: { color: C.dim, lineHeight: 20 },
  h: { color: C.text, fontSize: 18, fontWeight: "800", marginTop: 24, marginBottom: 10 },
  post: { flexDirection: "row", gap: 12, backgroundColor: C.card, borderRadius: R.m, padding: 10, marginBottom: 10 },
  thumb: { width: 64, height: 100, borderRadius: 8, backgroundColor: C.card2 },
  cap: { color: C.text, fontWeight: "700" },
  small: { color: C.dim, fontSize: 12, marginTop: 2, lineHeight: 17 },
  pill: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6 },
  pillText: { fontSize: 11, fontWeight: "800" },
  barBg: { height: 8, borderRadius: 4, backgroundColor: C.card2, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
});
