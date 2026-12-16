// Ein Beitrag im Vollbild: Video (Autoplay, Tippen = Pause, Ton aus/an) oder Foto,
// dazu Like (auch per Doppeltippen), Kommentare, Speichern, Teilen, Folgen, Umfrage
// und Menü (Melden, Blockieren, Löschen).
import { Ionicons } from "@expo/vector-icons";
import { useEventListener } from "expo";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { memo, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, AppState, Easing, Platform, Pressable, Share, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { block, deleteOwnPost, reportShare, reportView, setFollow, setLike, setSave, updateCaption, type Post } from "../lib/api";
import { APP_NAME, brand } from "../lib/brand";
import { errText } from "../lib/errors";
import { ago, num } from "../lib/format";
import { publicUrl } from "../lib/supabase";
import { C } from "../lib/theme";
import { useFeedback } from "./feedback";
import { Avatar, Name } from "./people";
import { PollCard } from "./poll-card";
import { CommentsSheet, ReportSheet, Sheet } from "./sheets";
import { Row } from "./ui";

type Props = {
  post: Post;
  active: boolean;
  // Nur Beiträge nahe am sichtbaren laden Video (spart Speicher und Daten)
  near: boolean;
  height: number;
  muted: boolean;
  onToggleMute: () => void;
  onChange: (p: Post) => void;
  onRemove: (id: string) => void;
  myId: string;
  bottomInset?: number;
};

// Einmal tippen → single (leicht verzögert), zweimal schnell → double an der Tipp-Stelle
const DOUBLE_MS = 280;
function useTaps(single: () => void, double: (x: number, y: number) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      double(locationX, locationY);
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      single();
    }, DOUBLE_MS);
  };
}

type Burst = { id: number; x: number; y: number; tilt: number };
function HeartBurst({ b, onDone }: { b: Burst; onDone: (id: number) => void }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start(() => onDone(b.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scale = a.interpolate({ inputRange: [0, 0.18, 0.32, 1], outputRange: [0.2, 1.3, 1, 1.15] });
  const opacity = a.interpolate({ inputRange: [0, 0.08, 0.7, 1], outputRange: [0, 1, 1, 0] });
  const translateY = a.interpolate({ inputRange: [0, 1], outputRange: [0, -70] });
  const ok = Number.isFinite(b.x) && Number.isFinite(b.y);
  return (
    <Animated.View
      pointerEvents="none"
      testID="heart-burst"
      style={[ok ? { position: "absolute", left: b.x - 55, top: b.y - 55 } : s.center, { opacity, transform: [{ translateY }, { scale }, { rotate: `${b.tilt}deg` }] }]}
    >
      <Ionicons name="heart" size={110} color={C.heart} style={s.iconShadow} />
    </Animated.View>
  );
}

let scoutHintShown = false;

function VideoLayer({ post, active, muted, onView, onDoubleTap }: { post: Post; active: boolean; muted: boolean; onView: (ms: number, done: boolean) => void; onDoubleTap: (x: number, y: number) => void }) {
  const url = publicUrl("medien", post.media_path)!;
  const player = useVideoPlayer({ uri: url }, (p) => {
    p.loop = true;
    p.muted = muted;
    p.timeUpdateEventInterval = 0.5;
  });
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const watched = useRef(0);
  const lastTick = useRef<number | null>(null);
  const done = useRef(false);

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    if (active) {
      setPaused(false);
      try {
        player.play();
      } catch {
        // Browser blockiert evtl. Autoplay mit Ton – dann stumm starten
        player.muted = true;
      }
    } else {
      player.pause();
      try {
        player.currentTime = 0;
      } catch {
        // ignorieren
      }
    }
  }, [active, player]);

  // Zuschauzeit zählen (nur echte Wiedergabe) und beim Verlassen an den Server melden
  useEventListener(player, "timeUpdate", () => {
    const now = Date.now();
    if (player.playing && lastTick.current) watched.current += Math.min(now - lastTick.current, 1000);
    lastTick.current = player.playing ? now : null;
  });
  useEventListener(player, "playToEnd", () => {
    done.current = true;
  });
  useEventListener(player, "statusChange", ({ status }) => {
    setLoading(status === "loading");
    setFailed(status === "error");
  });

  const report = () => {
    if (watched.current > 0 || done.current) onView(watched.current, done.current);
  };
  // Weggewischt → melden und neu zählen
  useEffect(() => {
    if (active) return;
    report();
    watched.current = 0;
    done.current = false;
    lastTick.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  // Seite verlassen → melden
  useEffect(
    () => () => report(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // App geht in den Hintergrund oder wird geschlossen → schon jetzt melden.
  // Der Server zählt pro Konto und Beitrag nur einen Aufruf, doppelt melden schadet also nicht.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") report();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    if (player.playing) {
      player.pause();
      setPaused(true);
    } else {
      player.play();
      setPaused(false);
    }
  };

  const onPress = useTaps(toggle, onDoubleTap);
  const landscape = (post.width ?? 9) > (post.height ?? 16);
  return (
    <Pressable onPress={onPress} style={StyleSheet.absoluteFill} accessibilityLabel={paused ? "Abspielen" : "Pause"} accessibilityHint="Zweimal tippen für Gefällt mir" testID="video-tap">
      <VideoView
        player={player}
        // Breite/Höhe ausdrücklich setzen: im Browser dehnt sich ein <video> sonst nicht über die ganze Fläche
        style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]}
        contentFit={landscape ? "contain" : "cover"}
        nativeControls={false}
        allowsPictureInPicture={false}
        surfaceType={Platform.OS === "android" ? "textureView" : undefined}
        pointerEvents="none"
      />
      {loading && active ? <ActivityIndicator color="#fff" size="large" style={s.center} /> : null}
      {failed ? (
        <View style={s.center}>
          <Ionicons name="alert-circle" size={42} color="#fff" />
          <Text style={{ color: "#fff", marginTop: 8 }}>Video kann nicht geladen werden.</Text>
        </View>
      ) : null}
      {paused && !failed ? (
        <View style={s.center} pointerEvents="none" testID="paused-icon">
          <Ionicons name="play" size={72} color="rgba(255,255,255,0.85)" />
        </View>
      ) : null}
    </Pressable>
  );
}

function PostViewInner({ post, active, near, height, muted, onToggleMute, onChange, onRemove, myId, bottomInset = 0 }: Props) {
  const { confirm, toast } = useFeedback();
  const [comments, setComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const mine = post.author_id === myId;
  const viewed = useRef(false);
  const latest = useRef(post);
  latest.current = post;
  const [bursts, setBursts] = useState<Burst[]>([]);
  const burstId = useRef(0);
  const thumb = publicUrl("medien", post.kind === "foto" ? post.media_path : post.thumb_path);

  // Foto: nach 1 Sekunde als angesehen melden
  useEffect(() => {
    if (!active || post.kind !== "foto" || mine || viewed.current) return;
    const t = setTimeout(() => {
      viewed.current = true;
      reportView(post.id, 1500, true).catch(() => {});
    }, 1100);
    return () => clearTimeout(t);
  }, [active, post.id, post.kind, mine]);

  const onView = (ms: number, done: boolean) => {
    if (mine) return;
    if (ms >= 1500 || done) reportView(post.id, ms, done).catch(() => {});
  };

  const optimistic = async (patch: Partial<Post>, action: () => Promise<void>) => {
    const before = post;
    onChange({ ...post, ...patch });
    try {
      await action();
    } catch (e) {
      onChange(before);
      toast(errText(e));
    }
  };

  const like = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const on = !post.liked;
    optimistic({ liked: on, like_count: post.like_count + (on ? 1 : -1) }, () => setLike(post.id, on));
    if (on && post.in_test && !mine && !scoutHintShown) {
      scoutHintShown = true;
      toast("Früher Tipp! Schafft der Beitrag die Testgruppe, wirst du Entdecker ⭐");
    }
  };
  // Doppeltippen: Herz zeigen und liken (entfernt nie ein Like)
  const doubleTap = (x: number, y: number) => {
    burstId.current += 1;
    const b = { id: burstId.current, x, y, tilt: Math.round(Math.random() * 30 - 15) };
    setBursts((list) => [...list.slice(-4), b]);
    if (!post.liked) like();
    else if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const photoTap = useTaps(() => {}, doubleTap);
  const save = () => {
    const on = !post.saved;
    optimistic({ saved: on, save_count: post.save_count + (on ? 1 : -1) }, () => setSave(post.id, on));
    toast(on ? "Gespeichert" : "Aus Gespeichert entfernt");
  };
  const follow = () => optimistic({ following: true, author_followers: post.author_followers + 1 }, () => setFollow(post.author_id, true));

  const share = async () => {
    const media = publicUrl("medien", post.media_path);
    const text = `${post.display_name} (@${post.username}) auf ${APP_NAME}${post.caption ? `: ${post.caption}` : ""}\n${media}\nIn der App öffnen: ${brand.scheme}://beitrag/${post.id}`;
    try {
      if (Platform.OS === "web") {
        const nav = globalThis.navigator as Navigator | undefined;
        if (nav?.share) await nav.share({ text });
        else if (nav?.clipboard) {
          await nav.clipboard.writeText(text);
          toast("Link kopiert");
        } else throw new Error("Teilen wird von diesem Browser nicht unterstützt.");
      } else {
        const r = await Share.share({ message: text });
        if (r.action !== Share.sharedAction) return;
      }
      if (!mine) {
        await reportShare(post.id).catch(() => {});
        onChange({ ...post, share_count: post.share_count + 1 });
      }
    } catch (e) {
      if (!/abort|cancel/i.test(String(e))) toast(errText(e));
    }
  };

  const doBlock = async () => {
    setMenu(false);
    const r = await confirm({ title: `@${post.username} blockieren?`, text: "Ihr seht gegenseitig keine Beiträge, Kommentare und Profile mehr. Du kannst das in den Einstellungen rückgängig machen.", confirm: "Blockieren", danger: true });
    if (!r.ok) return;
    try {
      await block(post.author_id);
      toast("Blockiert");
      onRemove(post.id);
    } catch (e) {
      toast(errText(e));
    }
  };

  const doDelete = async () => {
    setMenu(false);
    const r = await confirm({ title: "Beitrag löschen?", text: "Video/Foto, Likes und Kommentare werden endgültig gelöscht.", confirm: "Löschen", danger: true });
    if (!r.ok) return;
    try {
      await deleteOwnPost(post);
      toast("Beitrag gelöscht");
      onRemove(post.id);
    } catch (e) {
      toast(errText(e));
    }
  };

  const doEdit = async () => {
    setMenu(false);
    const r = await confirm({ title: "Beschreibung bearbeiten", confirm: "Speichern", input: { placeholder: "Beschreibung mit #hashtags", initial: post.caption } });
    if (!r.ok) return;
    try {
      await updateCaption(post.id, r.text);
      onChange({ ...post, caption: r.text });
      toast("Gespeichert");
    } catch (e) {
      toast(errText(e));
    }
  };

  const openProfile = () => router.push(`/nutzer/${post.username}`);

  return (
    <View style={{ height, backgroundColor: C.media }} testID={`post-${post.id}`}>
      {post.kind === "video" && near ? (
        <VideoLayer post={post} active={active} muted={muted} onView={onView} onDoubleTap={doubleTap} />
      ) : thumb ? (
        <Pressable onPress={photoTap} style={StyleSheet.absoluteFill} accessibilityHint="Zweimal tippen für Gefällt mir" testID="photo-tap">
          <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit={post.kind === "foto" ? "contain" : "cover"} cachePolicy="memory-disk" transition={150} accessibilityLabel={post.caption || "Foto"} />
        </Pressable>
      ) : null}
      {bursts.map((b) => (
        <HeartBurst key={b.id} b={b} onDone={(id) => setBursts((list) => list.filter((x) => x.id !== id))} />
      ))}

      {/* Verlauf unten für lesbaren Text */}
      <View pointerEvents="none" style={s.shade} />

      {/* Rechte Leiste */}
      <View style={[s.rail, { bottom: 24 + bottomInset }]}>
        <View style={{ alignItems: "center", marginBottom: 8 }}>
          <Pressable onPress={openProfile} accessibilityLabel={`Profil von ${post.display_name}`} testID="rail-avatar">
            <Avatar path={post.avatar_path} name={post.display_name} size={48} />
          </Pressable>
          {!mine && !post.following ? (
            <Pressable onPress={follow} style={s.plus} accessibilityLabel={`${post.display_name} folgen`} testID="rail-follow">
              <Ionicons name="add" size={16} color={C.onPrimary} />
            </Pressable>
          ) : null}
        </View>
        <RailBtn icon={post.liked ? "heart" : "heart-outline"} color={post.liked ? C.heart : "#fff"} label={num(post.like_count)} a11y={post.liked ? "Like entfernen" : "Gefällt mir"} onPress={like} testID="rail-like" />
        <RailBtn icon="chatbubble-ellipses" label={num(post.comment_count)} a11y="Kommentare" onPress={() => setComments(true)} testID="rail-comments" />
        <RailBtn icon={post.saved ? "bookmark" : "bookmark-outline"} color={post.saved ? C.primary : "#fff"} label={num(post.save_count)} a11y={post.saved ? "Nicht mehr speichern" : "Speichern"} onPress={save} testID="rail-save" />
        <RailBtn icon="arrow-redo" label={num(post.share_count)} a11y="Teilen" onPress={share} testID="rail-share" />
        {post.kind === "video" ? <RailBtn icon={muted ? "volume-mute" : "volume-high"} label={muted ? "Ton an" : "Ton aus"} a11y={muted ? "Ton einschalten" : "Ton ausschalten"} onPress={onToggleMute} testID="rail-mute" /> : null}
        <RailBtn icon="ellipsis-horizontal" label="Mehr" a11y="Weitere Optionen" onPress={() => setMenu(true)} testID="rail-more" />
      </View>

      {/* Infos unten links */}
      <View style={[s.info, { bottom: 20 + bottomInset }]}>
        {post.in_test ? (
          <Pressable
            onPress={() => (mine ? router.push("/statistik") : toast("Neu und gerade in der Testgruppe. Like ihn jetzt – schafft er es weiter, wirst du Entdecker ⭐"))}
            style={s.pill}
            accessibilityRole="button"
            testID="test-pill"
          >
            <Ionicons name="sparkles" size={13} color={C.violet} />
            <Text style={s.pillText}>{mine ? "In der Testgruppe · Statistik" : "Neu · Testgruppe"}</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={openProfile} style={{ flexDirection: "row", alignItems: "center", gap: 8 }} testID="post-author">
          <Name name={post.display_name} owner={post.author_is_owner} size={16} style={{ ...s.shadow, color: "#fff" }} />
          <Text style={[s.small, s.shadow]}>@{post.username} · {ago(post.created_at)}</Text>
        </Pressable>
        {post.caption ? (
          <Text style={[s.caption, s.shadow]} numberOfLines={expanded ? 12 : 3} onPress={() => setExpanded(!expanded)} testID="post-caption">
            {post.caption.split(/(#[\p{L}\p{N}_]{1,30})/u).map((part, i) =>
              part.startsWith("#") ? (
                <Text key={i} style={{ fontWeight: "800" }} onPress={() => router.push(`/hashtag/${encodeURIComponent(part.slice(1).toLowerCase())}`)}>
                  {part}
                </Text>
              ) : (
                <Text key={i}>{part}</Text>
              ),
            )}
          </Text>
        ) : null}
        {post.poll ? <PollCard postId={post.id} poll={post.poll} mine={mine} onChange={(poll) => onChange({ ...latest.current, poll })} /> : null}
        <Text style={[s.small, s.shadow, { marginTop: 6 }]}>{num(post.view_count)} {post.view_count === 1 ? "Aufruf" : "Aufrufe"}</Text>
      </View>

      {comments ? (
        <CommentsSheet postId={post.id} visible={comments} onClose={() => setComments(false)} onCount={(d) => onChange({ ...post, comment_count: Math.max(0, post.comment_count + d) })} />
      ) : null}
      {reporting ? <ReportSheet visible target={{ type: "beitrag", postId: post.id }} onClose={() => setReporting(false)} /> : null}
      <Sheet visible={menu} onClose={() => setMenu(false)} title="Optionen" testID="post-menu">
        {mine ? (
          <>
            <Row icon="create-outline" label="Beschreibung bearbeiten" onPress={doEdit} testID="menu-edit" />
            <Row icon="trash-outline" label="Beitrag löschen" danger onPress={doDelete} testID="menu-delete" />
          </>
        ) : (
          <>
            <Row
              icon="flag-outline"
              label="Beitrag melden"
              onPress={() => {
                setMenu(false);
                setReporting(true);
              }}
              testID="menu-report"
            />
            {post.following ? (
              <Row
                icon="person-remove-outline"
                label={`@${post.username} entfolgen`}
                onPress={() => {
                  setMenu(false);
                  optimistic({ following: false, author_followers: Math.max(0, post.author_followers - 1) }, () => setFollow(post.author_id, false));
                }}
                testID="menu-unfollow"
              />
            ) : null}
            {!post.author_is_owner ? <Row icon="ban-outline" label={`@${post.username} blockieren`} danger onPress={doBlock} testID="menu-block" /> : null}
          </>
        )}
      </Sheet>
    </View>
  );
}

function RailBtn({ icon, label, a11y, onPress, color = "#fff", testID }: { icon: keyof typeof Ionicons.glyphMap; label: string; a11y: string; onPress: () => void; color?: string; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={6} style={({ pressed }) => [s.railBtn, pressed && { transform: [{ scale: 0.9 }] }]} testID={testID}>
      <Ionicons name={icon} size={32} color={color} style={s.iconShadow} />
      <Text style={[s.railText, s.shadow]}>{label}</Text>
    </Pressable>
  );
}

export const PostView = memo(PostViewInner);

const s = StyleSheet.create({
  center: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" },
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 260, backgroundColor: "rgba(0,0,0,0.28)" },
  rail: { position: "absolute", right: 8, alignItems: "center", gap: 14 },
  plus: { position: "absolute", bottom: -9, alignSelf: "center", width: 22, height: 22, borderRadius: 11, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  railBtn: { alignItems: "center", minWidth: 56 },
  railText: { color: "#fff", fontSize: 12, fontWeight: "700", marginTop: 2 },
  info: { position: "absolute", left: 14, right: 90 },
  caption: { color: "#fff", fontSize: 15, lineHeight: 21, marginTop: 6 },
  small: { color: "rgba(255,255,255,0.8)", fontSize: 13 },
  shadow: { textShadowColor: "rgba(0,0,0,0.7)", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 8 },
  pillText: { color: C.text, fontSize: 12, fontWeight: "800" },
  iconShadow: { textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
});
