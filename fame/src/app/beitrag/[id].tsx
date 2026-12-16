// Beitrag(e) im Vollbild öffnen – aus Profil, Hashtag, Benachrichtigung oder per Link (fame://beitrag/<id>)
import { Ionicons } from "@expo/vector-icons";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FeedList } from "../../components/feed-list";
import { Btn, Empty, ErrorState, Loading } from "../../components/ui";
import { postsByIds, type Post } from "../../lib/api";
import { errText } from "../../lib/errors";
import { C } from "../../lib/theme";

export default function PostScreen() {
  const { id, ids } = useLocalSearchParams<{ id: string; ids?: string }>();
  const insets = useSafeAreaInsets();
  const list = (ids ? ids.split(",") : [id]).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const key = list.join(",");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      setPosts(await postsByIds(key.split(",").filter(Boolean)));
    } catch (e) {
      setErr(errText(e));
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  const start = posts ? Math.max(0, posts.findIndex((p) => p.id === id)) : 0;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const focused = useIsFocused();
  const media = !err && !!posts && posts.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: media ? C.media : C.bg }} testID="post-screen">
      {focused ? <StatusBar style={media ? "light" : "dark"} /> : null}
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !posts ? (
        <Loading />
      ) : posts.length === 0 ? (
        <Empty icon="eye-off-outline" title="Nicht verfügbar" text="Dieser Beitrag wurde gelöscht, entfernt oder ist für dich nicht sichtbar." action={<Btn label="Zurück" variant="secondary" onPress={back} />} />
      ) : (
        <FeedList posts={posts} setPosts={(fn) => setPosts((p) => fn(p ?? []))} initialIndex={start} bottomInset={insets.bottom} />
      )}
      <Pressable onPress={back} style={{ position: "absolute", top: insets.top + 8, left: 10, padding: 6 }} accessibilityLabel="Zurück" testID="post-back">
        <Ionicons name="chevron-back" size={30} color={media ? "#fff" : C.text} />
      </Pressable>
    </View>
  );
}
