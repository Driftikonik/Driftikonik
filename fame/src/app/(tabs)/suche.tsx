// Suche nach Nutzern und Hashtags. Ohne Suchbegriff: Karte der Challenge der Woche (falls es eine gibt).
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar, Name } from "../../components/people";
import { Empty, ErrorState, Loading, Screen } from "../../components/ui";
import { currentChallenge, searchTags, searchUsers, type Challenge, type TagHit, type UserHit } from "../../lib/api";
import { errText } from "../../lib/errors";
import { num, timeLeft } from "../../lib/format";
import { C, R } from "../../lib/theme";

export default function Search() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"nutzer" | "hashtags">("nutzer");
  const [users, setUsers] = useState<UserHit[] | null>(null);
  const [tags, setTags] = useState<TagHit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [challenge, setChallenge] = useState<Challenge | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      currentChallenge()
        .then((c) => alive && setChallenge(c))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );

  // Wer mit # beginnt, sucht Hashtags
  useEffect(() => {
    if (q.trim().startsWith("#")) setMode("hashtags");
  }, [q]);

  useEffect(() => {
    const term = q.trim();
    setErr(null);
    if (!term || term === "#") {
      setUsers(null);
      setTags(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    let alive = true;
    const t = setTimeout(async () => {
      try {
        if (mode === "nutzer") {
          const r = await searchUsers(term.replace(/^@/, ""));
          if (alive) setUsers(r);
        } else {
          const r = await searchTags(term);
          if (alive) setTags(r);
        }
      } catch (e) {
        if (alive) setErr(errText(e));
      } finally {
        if (alive) setLoading(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, mode, retry]);

  const list = mode === "nutzer" ? users : tags;

  return (
    <Screen edges={["top"]} testID="search">
      <View style={s.bar}>
        <Ionicons name="search" size={20} color={C.dim} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Nutzer oder #hashtag suchen"
          placeholderTextColor={C.faint}
          style={s.input}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          testID="search-input"
          accessibilityLabel="Suche"
        />
        {q ? (
          <Pressable onPress={() => setQ("")} hitSlop={10} accessibilityLabel="Suche leeren">
            <Ionicons name="close-circle" size={20} color={C.dim} />
          </Pressable>
        ) : null}
      </View>
      <View style={s.modes}>
        {(["nutzer", "hashtags"] as const).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[s.mode, mode === m && s.modeOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} testID={`search-mode-${m}`}>
            <Text style={[s.modeText, mode === m && { color: C.onPrimary }]}>{m === "nutzer" ? "Nutzer" : "Hashtags"}</Text>
          </Pressable>
        ))}
      </View>
      {err ? (
        <ErrorState text={err} onRetry={() => setRetry((r) => r + 1)} />
      ) : !q.trim() ? (
        <View style={{ flex: 1 }}>
          {challenge ? (
            <Pressable style={s.challenge} onPress={() => router.push({ pathname: "/challenge/[id]", params: { id: challenge.id } })} accessibilityRole="button" testID="search-challenge">
              <View style={s.trophy}>
                <Ionicons name="trophy" size={24} color={C.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.chKicker}>{challenge.running ? "Challenge der Woche" : "Challenge beendet – Gewinner ansehen"}</Text>
                <Text style={s.chTitle} numberOfLines={1}>
                  {challenge.title}
                </Text>
                <Text style={s.sub}>
                  #{challenge.hashtag} · {challenge.entries === 1 ? "1 Beitrag" : `${num(challenge.entries)} Beiträge`}
                  {challenge.running ? ` · ${timeLeft(challenge.ends_at)}` : ""}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.goldText} />
            </Pressable>
          ) : null}
          <Empty icon="search-outline" title="Finde Creator und Themen" text="Suche nach Namen, @benutzernamen oder #hashtags." />
        </View>
      ) : loading && !list ? (
        <Loading />
      ) : list && list.length === 0 ? (
        <Empty icon="sad-outline" title="Nichts gefunden" text={`Keine ${mode === "nutzer" ? "Nutzer" : "Hashtags"} zu „${q.trim()}“.`} />
      ) : mode === "nutzer" ? (
        <FlatList
          data={users ?? []}
          keyExtractor={(u) => u.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable style={s.row} onPress={() => router.push(`/nutzer/${item.username}`)} testID="search-user">
              <Avatar path={item.avatar_path} name={item.display_name} size={46} />
              <View style={{ flex: 1 }}>
                <Name name={item.display_name} owner={item.is_owner} />
                <Text style={s.sub}>
                  @{item.username} · {num(item.follower_count)} Follower
                </Text>
              </View>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={tags ?? []}
          keyExtractor={(t) => t.tag}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable style={s.row} onPress={() => router.push(`/hashtag/${encodeURIComponent(item.tag)}`)} testID="search-tag">
              <View style={s.hash}>
                <Text style={{ color: C.text, fontSize: 22, fontWeight: "800" }}>#</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontSize: 16, fontWeight: "700" }}>#{item.tag}</Text>
                <Text style={s.sub}>
                  {num(item.posts)} Beitr{item.posts === 1 ? "ag" : "äge"}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 8, margin: 12, paddingHorizontal: 14, backgroundColor: C.card, borderRadius: R.m, borderWidth: 1, borderColor: C.line },
  input: { flex: 1, color: C.text, fontSize: 16, minHeight: 48 },
  modes: { flexDirection: "row", gap: 8, paddingHorizontal: 12, marginBottom: 6 },
  mode: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: R.pill, backgroundColor: C.card },
  modeOn: { backgroundColor: C.primary },
  modeText: { color: C.text, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  sub: { color: C.dim, fontSize: 13, marginTop: 2 },
  challenge: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 12, marginTop: 6, padding: 14, borderRadius: R.l, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: "#F5DFA6" },
  trophy: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.gold, alignItems: "center", justifyContent: "center" },
  chKicker: { color: C.goldText, fontSize: 12, fontWeight: "800" },
  chTitle: { color: C.text, fontSize: 16, fontWeight: "800", marginTop: 1 },
  hash: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.card2, alignItems: "center", justifyContent: "center" },
});
