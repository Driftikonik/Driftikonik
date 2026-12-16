// Start: Vollbild-Feed mit den Reitern „Für dich“ und „Neu hier“ (+ Pokal, wenn es eine Challenge gibt)
import { Ionicons } from "@expo/vector-icons";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FeedList } from "../../components/feed-list";
import { Btn, Empty, ErrorState, Loading } from "../../components/ui";
import { currentChallenge, feedIds, postsByIds, type Challenge, type Post } from "../../lib/api";
import { errText } from "../../lib/errors";
import { C } from "../../lib/theme";

type Tab = "fuer-dich" | "neu-hier";

function useFeed(tab: Tab) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [state, setState] = useState<"laden" | "ok" | "fehler">("laden");
  const [err, setErr] = useState("");
  const [end, setEnd] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const shown = useRef<string[]>([]);
  const busy = useRef(false);

  const more = useCallback(
    async (reset = false) => {
      if (busy.current) return;
      busy.current = true;
      try {
        if (reset) shown.current = [];
        const ids = await feedIds(tab, shown.current, 8);
        const fresh = ids.filter((id) => !shown.current.includes(id));
        shown.current.push(...fresh);
        const rows = await postsByIds(fresh);
        setPosts((p) => (reset ? rows : [...p, ...rows]));
        setEnd(fresh.length === 0);
        setState("ok");
      } catch (e) {
        setErr(errText(e));
        if (reset) setState("fehler");
      } finally {
        busy.current = false;
      }
    },
    [tab],
  );

  useEffect(() => {
    more(true);
  }, [more]);

  const refresh = async () => {
    setRefreshing(true);
    await more(true);
    setRefreshing(false);
  };

  return { posts, setPosts, state, err, end, more, refresh, refreshing };
}

export default function FeedScreen() {
  const [tab, setTab] = useState<Tab>("fuer-dich");
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const forYou = useFeed("fuer-dich");
  const newHere = useFeed("neu-hier");
  const f = tab === "fuer-dich" ? forYou : newHere;
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  useEffect(() => {
    if (!focused) return;
    let alive = true;
    currentChallenge()
      .then((c) => alive && setChallenge(c))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [focused]);
  // Werden gerade Videos/Fotos im Vollbild gezeigt? Dann dunkler Grund und helle Schrift oben.
  const media = f.state === "ok" && f.posts.length > 0;

  const endCard = (
    <Empty
      icon="checkmark-done-circle-outline"
      title="Du bist auf dem neuesten Stand"
      text={tab === "fuer-dich" ? "Du hast alle aktuellen Beiträge gesehen. Schau später wieder vorbei oder probier „Neu hier“." : "Gerade gibt es keine weiteren neuen Creator. Lade selbst etwas hoch!"}
      action={<Btn label="Neu laden" icon="refresh" variant="secondary" onPress={f.refresh} />}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: media ? C.media : C.bg }} testID="feed-screen">
      {/* Über Videos helle Uhr/Akku-Symbole, sonst dunkle */}
      {focused ? <StatusBar style={media ? "light" : "dark"} /> : null}
      {f.state === "laden" ? (
        <Loading text="Feed wird geladen …" />
      ) : f.state === "fehler" ? (
        <ErrorState text={f.err} onRetry={() => f.more(true)} />
      ) : f.posts.length === 0 ? (
        <Empty
          icon="videocam-outline"
          title={tab === "fuer-dich" ? "Noch nichts Neues für dich" : "Gerade keine neuen Creator"}
          text="Sobald jemand ein Video oder Foto hochlädt, erscheint es hier. Sei die erste Person!"
          action={<Btn label="Jetzt hochladen" icon="add" onPress={() => router.navigate("/hochladen")} />}
        />
      ) : (
        <FeedList
          key={tab}
          posts={f.posts}
          setPosts={f.setPosts}
          onEndReached={() => !f.end && f.more()}
          refreshing={f.refreshing}
          onRefresh={f.refresh}
          footer={f.end ? endCard : null}
          paused={!focused}
          testID={`feed-${tab}`}
        />
      )}

      {/* Reiter oben */}
      <View style={[s.tabs, { top: insets.top + 8 }]} pointerEvents="box-none">
        {(["fuer-dich", "neu-hier"] as Tab[]).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} hitSlop={8} testID={`feedtab-${t}`}>
            <Text style={[s.tab, !media && s.tabLight, tab === t && (media ? s.tabOn : s.tabOnLight)]}>{t === "fuer-dich" ? "Für dich" : "Neu hier"}</Text>
            {tab === t ? <View style={s.underline} /> : null}
          </Pressable>
        ))}
      </View>
      {challenge ? (
        <Pressable
          style={[s.trophy, { top: insets.top + 2 }]}
          onPress={() => router.push({ pathname: "/challenge/[id]", params: { id: challenge.id } })}
          accessibilityRole="button"
          accessibilityLabel={`Challenge der Woche: ${challenge.title}`}
          hitSlop={8}
          testID="feed-challenge"
        >
          <Ionicons name="trophy" size={24} color={media ? C.gold : C.goldText} style={media ? s.iconShadow : undefined} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 28 },
  tab: { color: "rgba(255,255,255,0.65)", fontSize: 17, fontWeight: "700", textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 4 },
  tabOn: { color: "#fff" },
  // Ohne Video dahinter (leerer Feed, Laden, Fehler): dunkle Schrift ohne Schatten
  tabLight: { color: C.faint, textShadowRadius: 0 },
  tabOnLight: { color: C.text },
  trophy: { position: "absolute", right: 14, padding: 6 },
  iconShadow: { textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  underline: { height: 3, borderRadius: 2, backgroundColor: C.primary, marginTop: 4, width: 26, alignSelf: "center" },
});
