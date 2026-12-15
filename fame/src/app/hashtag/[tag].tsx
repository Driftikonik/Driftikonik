import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { PostGrid } from "../../components/post-grid";
import { Empty, ErrorState, Header, Loading, Screen } from "../../components/ui";
import { hashtagPostIds, postsByIds, type Post } from "../../lib/api";
import { errText } from "../../lib/errors";
import { C } from "../../lib/theme";

export default function HashtagScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const t = (tag ?? "").toLowerCase();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      setPosts(await postsByIds(await hashtagPostIds(t)));
    } catch (e) {
      setErr(errText(e));
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Screen testID="hashtag">
      <Header title={`#${t}`} />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !posts ? (
        <Loading />
      ) : posts.length === 0 ? (
        <Empty icon="pricetag-outline" title={`Noch nichts mit #${t}`} text="Nutze den Hashtag in deiner Beschreibung, dann erscheint dein Beitrag hier." />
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
          <PostGrid posts={posts} />
        </ScrollView>
      )}
    </Screen>
  );
}
