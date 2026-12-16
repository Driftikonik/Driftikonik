// Admin-Aufrufe. Der Server lässt sie NUR für das eingetragene Besitzer-Konto zu
// (Funktion require_owner in supabase/schema.sql) und protokolliert jede Aktion.
import { must } from "./errors";
import { sb } from "./supabase";

export type AdminOverview = { users: number; banned: number; posts: number; removed_posts: number; comments: number; open_reports: number; priority_reports: number };
export type AdminUser = {
  id: string; username: string; display_name: string; email: string; created_at: string; banned_at: string | null;
  ban_reason: string | null; post_count: number; follower_count: number; open_reports: number; is_owner: boolean;
};
export type AdminPost = {
  id: string; author_id: string; username: string; kind: "video" | "foto"; caption: string; media_path: string; thumb_path: string | null;
  status: "aktiv" | "entfernt"; removed_reason: string | null; view_count: number; like_count: number; comment_count: number; created_at: string; open_reports: number;
};
export type AdminComment = { id: string; post_id: string; author_id: string; username: string; body: string; status: string; created_at: string; open_reports: number };
export type AdminReport = {
  id: string; target_type: "beitrag" | "kommentar" | "nutzer"; reason: string; details: string; priority: boolean; status: string; created_at: string;
  reporter_username: string; post_id: string | null; post_kind: "video" | "foto" | null; post_caption: string | null; post_media_path: string | null;
  post_thumb_path: string | null; post_status: string | null; comment_id: string | null; comment_body: string | null; comment_status: string | null;
  user_id: string | null; target_username: string | null; target_banned: boolean | null;
};
export type AdminLog = { id: number; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>; created_at: string };

export async function overview(): Promise<AdminOverview> {
  return (must(await sb().rpc("admin_overview")) as AdminOverview[])[0];
}
export async function users(q: string): Promise<AdminUser[]> {
  return (must(await sb().rpc("admin_users", { p_q: q.trim(), p_limit: 100 })) as AdminUser[]) || [];
}
export async function posts(status: "alle" | "aktiv" | "entfernt"): Promise<AdminPost[]> {
  return (must(await sb().rpc("admin_posts", { p_status: status, p_limit: 100 })) as AdminPost[]) || [];
}
export async function commentsList(): Promise<AdminComment[]> {
  return (must(await sb().rpc("admin_comments", { p_limit: 100 })) as AdminComment[]) || [];
}
export async function reports(status: "offen" | "alle"): Promise<AdminReport[]> {
  return (must(await sb().rpc("admin_reports", { p_status: status, p_limit: 200 })) as AdminReport[]) || [];
}
export async function logList(): Promise<AdminLog[]> {
  return (must(await sb().rpc("admin_log_list", { p_limit: 200 })) as AdminLog[]) || [];
}

// Beitrag entfernen. Mit deleteFiles werden die Dateien endgültig gelöscht (spart Speicher,
// illegale Inhalte bleiben nicht online). Ohne deleteFiles kann man ihn wiederherstellen.
export async function removePost(postId: string, reason: string, deleteFiles: boolean) {
  const rows = must(await sb().rpc("admin_remove_post", { p_post: postId, p_reason: reason.trim() })) as { media_path: string; thumb_path: string | null }[];
  if (deleteFiles && rows?.[0]) {
    const paths = [rows[0].media_path, rows[0].thumb_path].filter(Boolean) as string[];
    const r = await sb().storage.from("medien").remove(paths);
    if (r.error) throw new Error("Beitrag ist ausgeblendet, aber die Datei konnte nicht gelöscht werden: " + r.error.message);
    must(await sb().rpc("admin_log_file_delete", { p_paths: paths }));
  }
}
export async function restorePost(postId: string) {
  must(await sb().rpc("admin_restore_post", { p_post: postId }));
}
export async function removeComment(commentId: string, reason: string) {
  must(await sb().rpc("admin_remove_comment", { p_comment: commentId, p_reason: reason.trim() }));
}
export async function banUser(userId: string, reason: string) {
  must(await sb().rpc("admin_ban_user", { p_user: userId, p_reason: reason.trim() }));
}
export async function unbanUser(userId: string) {
  must(await sb().rpc("admin_unban_user", { p_user: userId }));
}
export async function setReport(reportId: string, status: "offen" | "erledigt" | "abgelehnt") {
  must(await sb().rpc("admin_set_report", { p_report: reportId, p_status: status }));
}

// Challenge der Woche
export type AdminChallenge = { id: string; title: string; hashtag: string; starts_at: string; ends_at: string; entries: number; running: boolean };
export async function challenges(): Promise<AdminChallenge[]> {
  return (must(await sb().rpc("admin_challenges", { p_limit: 20 })) as AdminChallenge[]) || [];
}
export async function startChallenge(title: string, hashtag: string, description: string, days: number): Promise<string> {
  return must(await sb().rpc("admin_start_challenge", { p_title: title.trim(), p_hashtag: hashtag.trim(), p_description: description.trim(), p_days: days })) as string;
}
export async function endChallenge(id: string) {
  must(await sb().rpc("admin_end_challenge", { p_id: id }));
}

export const ACTION_LABEL: Record<string, string> = {
  challenge_gestartet: "Challenge gestartet",
  challenge_beendet: "Challenge beendet",
  beitrag_entfernt: "Beitrag entfernt",
  beitrag_wiederhergestellt: "Beitrag wiederhergestellt",
  kommentar_entfernt: "Kommentar entfernt",
  konto_gesperrt: "Konto gesperrt",
  konto_entsperrt: "Konto entsperrt",
  meldung_erledigt: "Meldung erledigt",
  meldung_abgelehnt: "Meldung abgelehnt",
  meldung_offen: "Meldung wieder geöffnet",
  dateien_geloescht: "Dateien endgültig gelöscht",
};
