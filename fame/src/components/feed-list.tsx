// Senkrechte Wisch-Liste im Vollbild. Nur der sichtbare Beitrag spielt;
// nur direkte Nachbarn laden ihr Video vor (flüssig und sparsam).
import { useCallback, useMemo, useRef, useState, type ReactElement } from "react";
import { FlatList, Keyboard, Platform, RefreshControl, View } from "react-native";
import type { Post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { C } from "../lib/theme";
import { PostView } from "./post-view";

// Ton-Einstellung gilt für die ganze App-Sitzung. Im Browser stumm starten (Autoplay-Regeln).
let mutedGlobal = Platform.OS === "web";

export function FeedList({
  posts,
  setPosts,
  onEndReached,
  refreshing,
  onRefresh,
  footer,
  initialIndex = 0,
  bottomInset = 0,
  paused = false,
  testID,
}: {
  posts: Post[];
  setPosts: (fn: (p: Post[]) => Post[]) => void;
  onEndReached?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactElement | null;
  initialIndex?: number;
  bottomInset?: number;
  // z. B. wenn ein anderer Tab offen ist
  paused?: boolean;
  testID?: string;
}) {
  const { session } = useAuth();
  const myId = session?.user.id ?? "";
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(initialIndex);
  const [muted, setMuted] = useState(mutedGlobal);

  const onViewable = useRef(({ viewableItems }: { viewableItems: { index?: number | null; isViewable: boolean }[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setActive(first.index);
  }).current;

  const onChange = useCallback((p: Post) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x))), [setPosts]);
  const onRemove = useCallback((id: string) => setPosts((list) => list.filter((x) => x.id !== id)), [setPosts]);
  const toggleMute = useCallback(() => {
    setMuted((m) => {
      mutedGlobal = !m;
      return !m;
    });
  }, []);

  const getItemLayout = useMemo(() => (_: unknown, index: number) => ({ length: height, offset: height * index, index }), [height]);

  return (
    <View
      style={{ flex: 1, backgroundColor: C.media }}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        // Tastatur offen (z. B. beim Kommentieren): kleinere Höhe nicht übernehmen,
        // sonst springt die Liste zu einem anderen Beitrag und das Fenster schließt sich.
        if (Platform.OS !== "web" && height > 0 && h < height && Keyboard.isVisible()) return;
        setHeight(h);
      }}
      testID={testID}
    >
      {height > 0 ? (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          renderItem={({ item, index }) => (
            <PostView
              post={item}
              active={!paused && index === active}
              near={Math.abs(index - active) <= 1}
              height={height}
              muted={muted}
              onToggleMute={toggleMute}
              onChange={onChange}
              onRemove={onRemove}
              myId={myId}
              bottomInset={bottomInset}
            />
          )}
          extraData={`${active}-${muted}-${paused}`}
          pagingEnabled
          snapToInterval={Platform.OS === "web" ? height : undefined}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={getItemLayout}
          initialScrollIndex={initialIndex > 0 && initialIndex < posts.length ? initialIndex : undefined}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews={Platform.OS === "android"}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
          onEndReached={onEndReached}
          onEndReachedThreshold={2}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.primary} colors={[C.primary]} /> : undefined}
          ListFooterComponent={footer ? <View style={{ height, backgroundColor: C.bg }}>{footer}</View> : undefined}
        />
      ) : null}
    </View>
  );
}
