// Benachrichtigungen: neue Follower, Likes, Kommentare (live) und ab Version 2:
// Entdeckt (Volltreffer), Durchbruch (eigener Beitrag hat die Testgruppe geschafft), Challenge-Platz.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Avatar, Name } from "../../components/people";
import { Empty, ErrorState, Loading, Screen } from "../../components/ui";
import { markAllRead, notifications, type Notification } from "../../lib/api";
import { errText } from "../../lib/errors";
import { ago } from "../../lib/format";
import { publicUrl } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { setUnread, useUnread } from "../../lib/unread";

export default function Activity() {
  const [list, setList] = useState<Notification[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const unread = useUnread();

  const load = useCallback(async () => {
    setErr(null);
    try {
      setList(await notifications());
      await markAllRead();
      setUnread(0);
    } catch (e) {
      setErr(errText(e));
    }
  }, []);

  // Beim Öffnen und bei neuen Benachrichtigungen (Zähler steigt) neu laden
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, unread > 0]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const open = (n: Notification) => {
    if (n.type === "folgen" || !n.post_id) router.push(`/nutzer/${n.username}`);
    else router.push({ pathname: "/beitrag/[id]", params: { id: n.post_id } });
  };

  const text = (n: Notification) => {
    switch (n.type) {
      case "folgen":
        return "folgt dir jetzt.";
      case "like":
        return "gefällt dein Beitrag.";
      case "entdeckt":
        return "Volltreffer! Du hast diesen Beitrag früh geliked und jetzt hat er die Testgruppe geschafft ⭐";
      case "durchbruch":
        return "Dein Beitrag hat die Testgruppe geschafft und wird jetzt mehr Leuten gezeigt.";
      case "challenge":
        return n.place ? `Dein Beitrag ist auf Platz ${n.place} bei #${n.challenge_tag ?? "challenge"}. Glückwunsch!` : "Die Challenge ist vorbei – schau dir die Gewinner an.";
      default:
        return `hat kommentiert: „${(n.comment_body ?? "").slice(0, 80)}“`;
    }
  };
  // Systemmeldungen zeigen ein Symbol statt eines Profilbilds
  const special = (n: Notification) =>
    n.type === "durchbruch"
      ? { icon: "rocket" as const, bg: C.primary, fg: C.onPrimary, title: "Durchbruch!" }
      : n.type === "challenge"
        ? { icon: "trophy" as const, bg: C.gold, fg: C.text, title: n.place ? `Platz ${n.place} bei #${n.challenge_tag ?? ""}` : "Challenge beendet" }
        : null;

  return (
    <Screen edges={["top"]} testID="activity">
      <Text style={s.title}>Aktivität</Text>
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !list ? (
        <Loading />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(n) => String(n.id)}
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
          ListEmptyComponent={<Empty icon="notifications-outline" title="Noch keine Benachrichtigungen" text="Wenn dir jemand folgt, etwas liked oder kommentiert – oder du einen Beitrag früh entdeckt hast –, siehst du es hier." />}
          renderItem={({ item }) => {
            const thumb = item.post_id ? publicUrl("medien", item.post_kind === "foto" ? item.media_path : item.thumb_path) : null;
            const sp = special(item);
            const badge =
              item.type === "like"
                ? { icon: "heart" as const, bg: C.heart }
                : item.type === "folgen"
                  ? { icon: "person-add" as const, bg: C.violet }
                  : item.type === "entdeckt"
                    ? { icon: "star" as const, bg: C.gold }
                    : { icon: "chatbubble" as const, bg: C.primary };
            return (
              <Pressable style={[s.row, !item.read_at && s.unread, item.type === "entdeckt" && s.gold]} onPress={() => open(item)} testID={`notif-${item.type}`}>
                {sp ? (
                  <View style={[s.big, { backgroundColor: sp.bg }]}>
                    <Ionicons name={sp.icon} size={22} color={sp.fg} />
                  </View>
                ) : (
                  <View>
                    <Avatar path={item.avatar_path} name={item.display_name} size={44} />
                    <View style={[s.kind, { backgroundColor: badge.bg }]}>
                      <Ionicons name={badge.icon} size={10} color="#fff" />
                    </View>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  {sp ? <Text style={s.sysTitle}>{sp.title}</Text> : <Name name={item.display_name} owner={item.actor_is_owner} size={15} />}
                  <Text style={s.text} numberOfLines={sp || item.type === "entdeckt" ? 4 : 2}>
                    {text(item)}
                  </Text>
                  <Text style={s.time}>{ago(item.created_at)}</Text>
                </View>
                {thumb ? <Image source={{ uri: thumb }} style={s.thumb} contentFit="cover" /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  title: { color: C.text, fontSize: 24, fontWeight: "800", paddingHorizontal: 16, paddingVertical: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  unread: { backgroundColor: C.primarySoft },
  gold: { backgroundColor: C.goldSoft },
  big: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  sysTitle: { color: C.text, fontSize: 15, fontWeight: "800" },
  kind: { position: "absolute", right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: C.bg },
  text: { color: C.text, fontSize: 14, marginTop: 2 },
  time: { color: C.faint, fontSize: 12, marginTop: 2 },
  thumb: { width: 44, height: 60, borderRadius: 6, backgroundColor: C.card2 },
});
