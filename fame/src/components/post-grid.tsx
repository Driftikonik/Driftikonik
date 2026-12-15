// Raster mit Vorschaubildern (Profil, Hashtag, Gespeichert). Tippen öffnet den Beitrag im Vollbild.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { Post } from "../lib/api";
import { num } from "../lib/format";
import { publicUrl } from "../lib/supabase";
import { C } from "../lib/theme";

export function openPosts(ids: string[], index: number) {
  router.push({ pathname: "/beitrag/[id]", params: { id: ids[index], ids: ids.slice(0, 60).join(",") } });
}

export function PostGrid({ posts }: { posts: Post[] }) {
  const { width } = useWindowDimensions();
  const w = (Math.min(width, 700) - 4) / 3;
  const ids = posts.map((p) => p.id);
  return (
    <View style={s.grid}>
      {posts.map((p, i) => {
        const img = publicUrl("medien", p.kind === "foto" ? p.media_path : p.thumb_path);
        return (
          <Pressable key={p.id} onPress={() => openPosts(ids, i)} style={{ width: w, height: w * 1.6 }} accessibilityLabel={p.caption || (p.kind === "video" ? "Video" : "Foto")} testID="grid-item">
            {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={100} /> : null}
            <View style={s.badge}>
              <Ionicons name={p.kind === "video" ? "play" : "image"} size={12} color="#fff" />
              <Text style={s.badgeText}>{num(p.view_count)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 2, backgroundColor: C.bg },
  badge: { position: "absolute", left: 6, bottom: 6, flexDirection: "row", alignItems: "center", gap: 3 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "700", textShadowColor: "rgba(0,0,0,0.8)", textShadowRadius: 3 },
});
