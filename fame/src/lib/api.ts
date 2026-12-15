// Alle Server-Aufrufe der App an einer Stelle.
// Die Rechte prüft der Server (Row Level Security + Funktionen in supabase/schema.sql).
import { must } from "./errors";
import { sb } from "./supabase";

export type Post = {
  id: string;
  author_id: string;
  kind: "video" | "foto";
  media_path: string;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  caption: string;
  hashtags: string[];
  created_at: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  share_count: number;
  save_count: number;
  username: string;
  display_name: string;
  avatar_path: string | null;
  author_is_owner: boolean;
  author_followers: number;
  liked: boolean;
  saved: boolean;
  following: boolean;
};

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  follower_count: number;
  following_count: number;
  like_count: number;
  post_count: number;
  created_at: string;
};

export type ProfileView = Profile & { is_owner: boolean; i_follow: boolean; i_blocked: boolean; is_me: boolean };

export type Comment = {
  id: string;
  body: string;
  created_at: string;
  author_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  author_is_owner: boolean;
  is_mine: boolean;
};

export type Notification = {
  id: number;
  type: "folgen" | "like" | "kommentar";
  created_at: string;
  read_at: string | null;
  post_id: string | null;
  comment_body: string | null;
  actor_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  actor_is_owner: boolean;
  thumb_path: string | null;
  media_path: string | null;
  post_kind: "video" | "foto" | null;
};

export type UserHit = { id: string; username: string; display_name: string; avatar_path: string | null; is_owner: boolean; follower_count: number };
export type TagHit = { tag: string; posts: number };

export type ReportReason =
  | "minderjaehrige"
  | "sexuell"
  | "gewalt"
  | "hass"
  | "belaestigung"
  | "spam"
  | "urheberrecht"
  | "falschinfo"
  | "nachahmung"
  | "sonstiges";

export const REPORT_REASONS: { id: ReportReason; label: string; hint?: string }[] = [
  { id: "minderjaehrige", label: "Gefährdung von Minderjährigen", hint: "Wird sofort mit höchster Priorität geprüft." },
  { id: "sexuell", label: "Sexuelle Inhalte / Nacktheit" },
  { id: "gewalt", label: "Gewalt oder gefährliche Handlungen" },
  { id: "hass", label: "Hass oder Hetze" },
  { id: "belaestigung", label: "Mobbing oder Belästigung" },
  { id: "spam", label: "Spam oder Betrug" },
  { id: "urheberrecht", label: "Urheberrechtsverletzung" },
  { id: "falschinfo", label: "Gefährliche Falschinformation" },
  { id: "nachahmung", label: "Gibt sich als jemand anderes aus" },
  { id: "sonstiges", label: "Etwas anderes" },
];

export const INTERESTS = [
  "musik", "tanz", "comedy", "sport", "fitness", "gaming", "kochen", "reisen", "mode", "beauty",
  "kunst", "fotografie", "tiere", "natur", "technik", "lernen", "autos", "film", "buecher", "diy",
];
export const INTEREST_LABEL: Record<string, string> = {
  musik: "Musik", tanz: "Tanz", comedy: "Comedy", sport: "Sport", fitness: "Fitness", gaming: "Gaming",
  kochen: "Kochen", reisen: "Reisen", mode: "Mode", beauty: "Beauty", kunst: "Kunst", fotografie: "Fotografie",
  tiere: "Tiere", natur: "Natur", technik: "Technik", lernen: "Lernen", autos: "Autos", film: "Film",
  buecher: "Bücher", diy: "Selbermachen",
};

async function uid(): Promise<string> {
  const { data } = await sb().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Bitte melde dich an.");
  return id;
}

// ---------- Beiträge ----------
export async function postsByIds(ids: string[]): Promise<Post[]> {
  if (!ids.length) return [];
  const rows = must(await sb().rpc("post_rows", { p_ids: ids })) as (Post & { ord: number })[];
  return (rows || []).sort((a, b) => a.ord - b.ord);
}

export async function feedIds(tab: "fuer-dich" | "neu-hier", exclude: string[], limit = 8): Promise<string[]> {
  const fn = tab === "fuer-dich" ? "feed_for_you" : "feed_new_here";
  // Nur die letzten 200 gezeigten ausschließen (Anfrage bleibt klein)
  return (must(await sb().rpc(fn, { p_limit: limit, p_exclude: exclude.slice(-200) })) as string[]) || [];
}

export async function userPostIds(userId: string): Promise<string[]> {
  return (must(await sb().rpc("posts_by_user", { p_user: userId, p_limit: 60 })) as string[]) || [];
}

export async function savedPostIds(): Promise<string[]> {
  return (must(await sb().rpc("my_saved_posts", { p_limit: 100 })) as string[]) || [];
}

export async function hashtagPostIds(tag: string): Promise<string[]> {
  return (must(await sb().rpc("posts_by_hashtag", { p_tag: tag.toLowerCase(), p_limit: 60 })) as string[]) || [];
}

export async function setLike(postId: string, on: boolean) {
  const me = await uid();
  if (on) {
    const r = await sb().from("likes").insert({ post_id: postId, user_id: me });
    if (r.error && r.error.code !== "23505") must(r);
  } else must(await sb().from("likes").delete().eq("post_id", postId).eq("user_id", me));
}

export async function setSave(postId: string, on: boolean) {
  const me = await uid();
  if (on) {
    const r = await sb().from("saves").insert({ post_id: postId, user_id: me });
    if (r.error && r.error.code !== "23505") must(r);
  } else must(await sb().from("saves").delete().eq("post_id", postId).eq("user_id", me));
}

export async function setFollow(userId: string, on: boolean) {
  const me = await uid();
  if (on) {
    const r = await sb().from("follows").insert({ follower_id: me, followee_id: userId });
    if (r.error && r.error.code !== "23505") must(r);
  } else must(await sb().from("follows").delete().eq("follower_id", me).eq("followee_id", userId));
}

export async function reportView(postId: string, watchedMs: number, completed: boolean) {
  // Fehler hier sind unkritisch (z. B. Limit erreicht) – nicht stören
  await sb().rpc("report_view", { p_post: postId, p_watched_ms: Math.round(watchedMs), p_completed: completed });
}

export async function reportShare(postId: string) {
  await sb().rpc("report_share", { p_post: postId });
}

export async function updateCaption(postId: string, caption: string) {
  must(await sb().from("posts").update({ caption }).eq("id", postId));
}

// Eigenen Beitrag löschen: zuerst den Eintrag, dann die Dateien (spart Speicher)
export async function deleteOwnPost(post: { id: string; media_path: string; thumb_path: string | null }) {
  must(await sb().from("posts").delete().eq("id", post.id));
  const paths = [post.media_path, post.thumb_path].filter(Boolean) as string[];
  await sb().storage.from("medien").remove(paths);
}

export async function createPost(p: {
  kind: "video" | "foto";
  media_path: string;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  content_hash: string;
  caption: string;
}): Promise<string> {
  const me = await uid();
  const row = must(await sb().from("posts").insert({ ...p, author_id: me }).select("id").single()) as { id: string };
  return row.id;
}

// ---------- Kommentare ----------
export async function comments(postId: string): Promise<Comment[]> {
  return (must(await sb().rpc("post_comments", { p_post: postId, p_limit: 200 })) as Comment[]) || [];
}

export async function addComment(postId: string, body: string) {
  const me = await uid();
  must(await sb().from("comments").insert({ post_id: postId, author_id: me, body: body.trim() }));
}

export async function deleteComment(id: string) {
  must(await sb().from("comments").delete().eq("id", id));
}

// ---------- Profile ----------
export async function myProfile(): Promise<Profile | null> {
  const me = await uid();
  const r = await sb()
    .from("profiles")
    .select("id,username,display_name,bio,avatar_path,follower_count,following_count,like_count,post_count,created_at")
    .eq("id", me)
    .maybeSingle();
  return must(r) as Profile | null;
}

export async function amIOwner(): Promise<boolean> {
  const r = await sb().rpc("am_i_owner");
  return !r.error && r.data === true;
}

// Gesperrt? Dann kommt der Grund zurück, sonst null.
export async function myBanReason(): Promise<string | null> {
  const r = await sb().rpc("my_ban_reason");
  return (must(r) as string | null) ?? null;
}

export async function profileView(username: string): Promise<ProfileView | null> {
  const rows = must(await sb().rpc("profile_view", { p_username: username })) as ProfileView[];
  return rows?.[0] ?? null;
}

export async function usernameStatus(name: string): Promise<"frei" | "vergeben" | "reserviert" | "ungueltig"> {
  return must(await sb().rpc("username_free", { p_username: name })) as "frei" | "vergeben" | "reserviert" | "ungueltig";
}

export async function createProfile(p: { username: string; display_name: string; birth_date: string; bio: string; interests: string[]; avatar_path: string | null }) {
  must(
    await sb().rpc("create_profile", {
      p_username: p.username.trim().toLowerCase(),
      p_display_name: p.display_name.trim(),
      p_birth_date: p.birth_date,
      p_bio: p.bio.trim(),
      p_interests: p.interests,
      p_avatar_path: p.avatar_path,
    }),
  );
}

export async function updateProfile(p: { username: string; display_name: string; bio: string; avatar_path: string | null }) {
  const me = await uid();
  must(
    await sb()
      .from("profiles")
      .update({ username: p.username.trim().toLowerCase(), display_name: p.display_name.trim(), bio: p.bio.trim(), avatar_path: p.avatar_path })
      .eq("id", me),
  );
}

export async function myInterests(): Promise<string[]> {
  const me = await uid();
  const r = must(await sb().from("profile_private").select("interests").eq("user_id", me).maybeSingle()) as { interests: string[] } | null;
  return r?.interests ?? [];
}

export async function setInterests(list: string[]) {
  const me = await uid();
  must(await sb().from("profile_private").update({ interests: list }).eq("user_id", me));
}

// ---------- Suche ----------
export async function searchUsers(q: string): Promise<UserHit[]> {
  return (must(await sb().rpc("search_users", { p_q: q, p_limit: 30 })) as UserHit[]) || [];
}
export async function searchTags(q: string): Promise<TagHit[]> {
  return (must(await sb().rpc("search_hashtags", { p_q: q.replace(/^#/, ""), p_limit: 30 })) as TagHit[]) || [];
}

// ---------- Benachrichtigungen ----------
export async function notifications(): Promise<Notification[]> {
  return (must(await sb().rpc("my_notifications", { p_limit: 80 })) as Notification[]) || [];
}
export async function unreadCount(): Promise<number> {
  const me = await uid();
  const r = await sb().from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", me).is("read_at", null);
  return r.count ?? 0;
}
export async function markAllRead() {
  const me = await uid();
  await sb().from("notifications").update({ read_at: new Date().toISOString() }).eq("recipient_id", me).is("read_at", null);
}

// ---------- Melden und Blockieren ----------
export async function report(
  target: { type: "beitrag"; postId: string } | { type: "kommentar"; commentId: string } | { type: "nutzer"; userId: string },
  reason: ReportReason,
  details: string,
) {
  const me = await uid();
  const row: Record<string, unknown> = { reporter_id: me, target_type: target.type, reason, details: details.trim().slice(0, 500) };
  if (target.type === "beitrag") row.post_id = target.postId;
  if (target.type === "kommentar") row.comment_id = target.commentId;
  if (target.type === "nutzer") row.user_id = target.userId;
  const r = await sb().from("reports").insert(row);
  if (r.error?.code === "23505") throw new Error("Du hast das bereits gemeldet. Danke!");
  must(r);
}

export async function block(userId: string) {
  const me = await uid();
  const r = await sb().from("blocks").insert({ blocker_id: me, blocked_id: userId });
  if (r.error && r.error.code !== "23505") must(r);
}
export async function unblock(userId: string) {
  const me = await uid();
  must(await sb().from("blocks").delete().eq("blocker_id", me).eq("blocked_id", userId));
}
export async function blockedUsers(): Promise<{ id: string; username: string; display_name: string; avatar_path: string | null }[]> {
  const me = await uid();
  const ids = ((must(await sb().from("blocks").select("blocked_id").eq("blocker_id", me)) as { blocked_id: string }[]) || []).map((b) => b.blocked_id);
  if (!ids.length) return [];
  return (must(await sb().from("profiles").select("id,username,display_name,avatar_path").in("id", ids)) as {
    id: string;
    username: string;
    display_name: string;
    avatar_path: string | null;
  }[]) || [];
}

// ---------- Statistik ----------
export type Stats = {
  posts: number; views: number; completes: number; likes: number; comments: number; shares: number; saves: number;
  followers: number; new_followers_7d: number; new_followers_30d: number;
};
export type PostStat = {
  id: string; kind: "video" | "foto"; caption: string; thumb_path: string | null; media_path: string; created_at: string;
  status: string; verteilung: "test" | "wachsend" | "ruhend"; stage: number; view_count: number; complete_count: number;
  like_count: number; comment_count: number; share_count: number; save_count: number; avg_watch_ms: number | null; duration_ms: number | null;
};
export async function myStats(): Promise<Stats | null> {
  const rows = must(await sb().rpc("my_stats")) as Stats[];
  return rows?.[0] ?? null;
}
export async function myPostStats(): Promise<PostStat[]> {
  return (must(await sb().rpc("my_post_stats", { p_limit: 100 })) as PostStat[]) || [];
}

// ---------- Konto löschen ----------
async function removeFolder(bucket: "medien" | "avatare", folder: string) {
  for (let round = 0; round < 20; round++) {
    const { data, error } = await sb().storage.from(bucket).list(folder, { limit: 100 });
    if (error || !data || !data.length) return;
    const paths = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (!paths.length) return;
    await sb().storage.from(bucket).remove(paths);
    if (data.length < 100) return;
  }
}

export async function deleteMyAccount() {
  const me = await uid();
  if (await amIOwner()) {
    throw new Error("Das Besitzer-Konto kann in der App nicht gelöscht werden. Ändere zuerst den Besitzer in Supabase.");
  }
  // Erst eigene Dateien löschen, dann das Konto (alle Daten werden mitgelöscht)
  await removeFolder("medien", me);
  await removeFolder("avatare", me);
  must(await sb().rpc("delete_my_account"));
  await sb().auth.signOut({ scope: "local" });
}
