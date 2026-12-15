// Ende-zu-Ende-Test der Datenbank und der Sicherheitsregeln gegen die ECHTE lokale Supabase
// (Anmeldung, Datenbank mit RLS, Speicher). Alle Konten sind echte Testkonten mit E-Mail-Code.
// Start: node tools/db-test.mjs   (vorher: supabase start, node tools/mail-sink.mjs, schema.sql eingespielt)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { check, client, done, expectError, latestCode, localEnv, newAccount, tinyPng, uniq } from "./lib.mjs";

const { dbUrl } = localEnv();
const sql = (q) => execFileSync("psql", [dbUrl, "-At", "-v", "ON_ERROR_STOP=1", "-c", q], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fame-db-"));
function testVideo(label, seconds = 3) {
  const f = path.join(tmp, `${label}.mp4`);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", `testsrc2=size=360x640:rate=24`, "-f", "lavfi", "-i", "sine=frequency=330",
    "-t", String(seconds), "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-metadata", `title=${label}`, f]);
  return fs.readFileSync(f);
}
async function upload(acc, bytes, ext, type) {
  const p = `${acc.uid}/${uniq()}.${ext}`;
  const r = await acc.sb.storage.from("medien").upload(p, bytes, { contentType: type, upsert: false });
  if (r.error) throw new Error("Upload: " + r.error.message);
  return p;
}
async function postVideo(acc, caption = "Mein Video #test", seconds = 3) {
  const v = await upload(acc, testVideo("v" + uniq(), seconds), "mp4", "video/mp4");
  const t = await upload(acc, tinyPng(Math.floor(Math.random() * 1e6)), "png", "image/png");
  const r = await acc.sb.from("posts").insert({ author_id: acc.uid, kind: "video", media_path: v, thumb_path: t, width: 360, height: 640, duration_ms: seconds * 1000, content_hash: "x" + uniq(), caption }).select("id").single();
  if (r.error) throw new Error("Beitrag: " + r.error.message);
  return r.data.id;
}
const feedIds = async (acc, fn = "feed_for_you", ex = []) => (await acc.sb.rpc(fn, { p_limit: 30, p_exclude: ex })).data || [];

// Testdaten früherer Läufe entfernen (nur Konten mit @fame.test), damit der Test wiederholbar ist
sql("delete from public.app_owner; delete from auth.users where email like '%@fame.test';");
console.log("1) Registrierung, Bestätigungscode, Anmeldung, Passwort vergessen");
const A = await newAccount("anna");
check(!!A.uid, "Konto mit E-Mail-Code bestätigt");
{
  const sb = client();
  const ok = await sb.auth.signInWithPassword({ email: A.email, password: A.password });
  check(!ok.error, "Anmeldung mit E-Mail und Passwort");
  const bad = await sb.auth.signInWithPassword({ email: A.email, password: "falsch123" });
  check(!!bad.error, "Falsches Passwort wird abgelehnt");
  const unconfirmed = client();
  const em = `ohnecode-${uniq()}@fame.test`;
  await unconfirmed.auth.signUp({ email: em, password: "Testpass123" });
  const r = await unconfirmed.auth.signInWithPassword({ email: em, password: "Testpass123" });
  check(!!r.error, "Ohne bestätigte E-Mail keine Anmeldung");
  const weak = await client().auth.signUp({ email: `schwach-${uniq()}@fame.test`, password: "kurz" });
  check(!!weak.error, "Zu kurzes Passwort wird abgelehnt");
  // Passwort vergessen: Code per E-Mail, neues Passwort setzen
  const t0 = Date.now() - 1000;
  const fr = client();
  const rq = await fr.auth.resetPasswordForEmail(A.email);
  check(!rq.error, "Passwort-vergessen-E-Mail angefordert");
  const code = await latestCode(A.email, t0);
  const vr = await fr.auth.verifyOtp({ email: A.email, token: code, type: "recovery" });
  check(!vr.error, "Code aus der E-Mail bestätigt");
  const np = "NeuesPasswort" + Math.floor(Math.random() * 1e5);
  const up = await fr.auth.updateUser({ password: np });
  check(!up.error, "Neues Passwort gesetzt");
  const again = await client().auth.signInWithPassword({ email: A.email, password: np });
  check(!again.error, "Anmeldung mit neuem Passwort");
  A.password = np;
  await fr.auth.signOut();
}

console.log("2) Profil: Mindestalter, gesperrte Namen, private Daten");
{
  const young = await newAccount("jung", { profile: false });
  const d = new Date();
  d.setFullYear(d.getFullYear() - 15);
  await expectError(young.sb.rpc("create_profile", { p_username: "jung" + uniq(), p_display_name: "Jung", p_birth_date: d.toISOString().slice(0, 10) }), "mindestens 16", "Unter 16 Jahren: kein Profil");
  const d16 = new Date();
  d16.setFullYear(d16.getFullYear() - 16);
  d16.setDate(d16.getDate() - 1);
  const ok16 = await young.sb.rpc("create_profile", { p_username: "sechzehn" + uniq().slice(0, 6), p_display_name: "Sechzehn", p_birth_date: d16.toISOString().slice(0, 10) });
  check(!ok16.error, "Mit 16 Jahren: Profil möglich");
  const fake = await newAccount("fake", { profile: false });
  for (const n of ["niyadim", "n1yad1m", "niyadim_official", "admin", "4dm1n", "support", "fameteam", "fame", "team_fame", "moderator"]) {
    await expectError(fake.sb.rpc("create_profile", { p_username: n, p_display_name: "X", p_birth_date: "2000-01-01" }), "reserviert", `Benutzername „${n}“ gesperrt`);
  }
  for (const n of ["Niyadim", "FAME Team", "Support", "Ádmín", "Νiyadim"]) {
    await expectError(fake.sb.rpc("create_profile", { p_username: "ok" + uniq().slice(0, 8), p_display_name: n, p_birth_date: "2000-01-01" }), "reserviert", `Anzeigename „${n}“ gesperrt`);
  }
  const free = await fake.sb.rpc("username_free", { p_username: A.username });
  check(free.data === "vergeben", "Vergebener Benutzername wird erkannt");
  await expectError(fake.sb.rpc("create_profile", { p_username: A.username, p_display_name: "Kopie", p_birth_date: "2000-01-01" }), "vergeben", "Doppelter Benutzername abgelehnt");
  // Geburtsdatum privat
  const B0 = await newAccount("berta");
  const priv = await B0.sb.from("profile_private").select("*").eq("user_id", A.uid);
  check(!priv.error && priv.data.length === 0, "Fremdes Geburtsdatum ist nicht lesbar");
  const own = await A.sb.from("profile_private").select("birth_date").eq("user_id", A.uid).single();
  check(own.data?.birth_date === "1999-05-05", "Eigenes Geburtsdatum lesbar");
  const ban = await B0.sb.from("profiles").select("banned_at").limit(1);
  check(!!ban.error, "Sperr-Infos anderer Nutzer sind nicht lesbar");
  const pv = await B0.sb.rpc("profile_view", { p_username: A.username });
  check(pv.data?.[0] && !("birth_date" in pv.data[0]) && !("email" in pv.data[0]), "Öffentliches Profil ohne E-Mail und Geburtsdatum");
  await expectError(A.sb.from("profile_private").update({ birth_date: "2015-01-01" }).eq("user_id", A.uid), null, "Geburtsdatum nachträglich nicht änderbar");
  await expectError(A.sb.from("profiles").update({ follower_count: 99999 }).eq("id", A.uid), null, "Follower-Zahl nicht fälschbar");
  const ren = await A.sb.from("profiles").update({ display_name: "Niyadim" }).eq("id", A.uid);
  check(!!ren.error && ren.error.message.includes("reserviert"), "Nachträglich umbenennen zu „Niyadim“ gesperrt");
  globalThis.B0 = B0;
}

console.log("3) Upload: eigener Ordner, echte Datei, Doppel-Upload, Vorschaubild");
const B = globalThis.B0;
const C = await newAccount("carl");
let postA;
{
  const foreign = await B.sb.storage.from("medien").upload(`${A.uid}/fremd.png`, tinyPng(5), { contentType: "image/png" });
  check(!!foreign.error, "Upload in fremden Ordner verboten");
  const exe = await A.sb.storage.from("medien").upload(`${A.uid}/x.html`, Buffer.from("<b>x</b>"), { contentType: "text/html" });
  check(!!exe.error, "Falscher Dateityp verboten");
  await expectError(A.sb.from("posts").insert({ author_id: A.uid, kind: "foto", media_path: `${A.uid}/gibtsnicht.png`, content_hash: "h" + uniq() }), "nicht gefunden", "Beitrag ohne echte Datei abgelehnt");
  await expectError(A.sb.from("posts").insert({ author_id: B.uid, kind: "foto", media_path: `${B.uid}/x.png`, content_hash: "h" + uniq() }), null, "Beitrag im Namen eines anderen verboten");
  const vOnly = await upload(A, testVideo("ohnethumb"), "mp4", "video/mp4");
  await expectError(A.sb.from("posts").insert({ author_id: A.uid, kind: "video", media_path: vOnly, duration_ms: 3000, content_hash: "h" + uniq() }), "Vorschaubild", "Video ohne Vorschaubild abgelehnt");
  postA = await postVideo(A, "Hallo FAME #Erstes #musik");
  check(!!postA, "Video mit Vorschaubild hochgeladen");
  const row = sql(`select hashtags::text, size_bytes > 0, length(content_hash) from public.posts where id = '${postA}'`);
  check(row.startsWith("{erstes,musik}") || row.startsWith("{musik,erstes}"), "Hashtags aus der Beschreibung erkannt");
  check(row.includes("|t|32"), "Größe und Prüfsumme kommen vom Server (" + row + ")");
  // Gleiche Datei nochmal (anderer Name) → Doppel-Upload erkannt
  const bytes = testVideo("doppelt");
  const p1 = await upload(B, bytes, "mp4", "video/mp4");
  const t1 = await upload(B, tinyPng(77), "png", "image/png");
  const first = await B.sb.from("posts").insert({ author_id: B.uid, kind: "video", media_path: p1, thumb_path: t1, duration_ms: 3000, content_hash: "egal1" }).select("id").single();
  check(!first.error, "Erstes Hochladen klappt");
  const p2 = await upload(C, bytes, "mp4", "video/mp4");
  const t2 = await upload(C, tinyPng(78), "png", "image/png");
  await expectError(C.sb.from("posts").insert({ author_id: C.uid, kind: "video", media_path: p2, thumb_path: t2, duration_ms: 3000, content_hash: "egal2" }), "schon einmal hochgeladen", "Dasselbe Video ein zweites Mal: abgelehnt");
  const foto = await upload(C, tinyPng(4242), "png", "image/png");
  const fr = await C.sb.from("posts").insert({ author_id: C.uid, kind: "foto", media_path: foto, width: 1, height: 1, content_hash: "f" + uniq(), caption: "Foto #natur" }).select("id").single();
  check(!fr.error, "Foto hochgeladen");
  await expectError(A.sb.from("posts").update({ like_count: 5000, view_count: 99999 }).eq("id", postA), null, "Aufrufe/Likes nicht fälschbar");
  const cap = await A.sb.from("posts").update({ caption: "Neu #bearbeitet" }).eq("id", postA);
  check(!cap.error && sql(`select hashtags::text from public.posts where id='${postA}'`) === "{bearbeitet}", "Beschreibung änderbar, Hashtags folgen");
}

console.log("4) Feed: Testgruppe, Aufrufe, Fake-Schutz");
{
  const ids = await feedIds(B);
  check(ids.includes(postA), "Neues Video von 0-Follower-Creator erscheint sofort in „Für dich“");
  const nh = await feedIds(B, "feed_new_here");
  check(nh.includes(postA), "… und in „Neu hier“");
  const own = await feedIds(A);
  check(!own.includes(postA), "Eigenes Video nicht im eigenen Feed");
  const rows = (await B.sb.rpc("post_rows", { p_ids: [postA] })).data;
  check(rows?.[0]?.username === A.username && rows[0].author_is_owner === false, "Beitragsdaten mit Autor, kein Admin-Symbol");
  await A.sb.rpc("report_view", { p_post: postA, p_watched_ms: 3000, p_completed: true });
  check(sql(`select view_count from posts where id='${postA}'`) === "0", "Eigene Aufrufe zählen nicht");
  await B.sb.rpc("report_view", { p_post: postA, p_watched_ms: 500, p_completed: false });
  check(sql(`select view_count from posts where id='${postA}'`) === "0", "Unter 1,5 Sekunden zählt nicht");
  await B.sb.rpc("report_view", { p_post: postA, p_watched_ms: 2000, p_completed: false });
  await B.sb.rpc("report_view", { p_post: postA, p_watched_ms: 2500, p_completed: false });
  check(sql(`select view_count||'/'||complete_count from posts where id='${postA}'`) === "1/0", "Ein Konto = ein Aufruf");
  await B.sb.rpc("report_view", { p_post: postA, p_watched_ms: 3000, p_completed: true });
  await B.sb.rpc("report_view", { p_post: postA, p_watched_ms: 3000, p_completed: true });
  check(sql(`select view_count||'/'||complete_count from posts where id='${postA}'`) === "1/1", "Zu Ende geschaut zählt einmal");
  await B.sb.rpc("report_view", { p_post: postA, p_watched_ms: 9999999, p_completed: true });
  check(Number(sql(`select watched_ms from post_views where post_id='${postA}'`)) <= 4000, "Unmögliche Zuschauzeit wird begrenzt");
  const after = await feedIds(B);
  check(!after.includes(postA), "Gesehenes Video kommt nicht sofort wieder");
  const direct = await B.sb.from("post_views").insert({ post_id: postA, viewer_id: B.uid });
  check(!!direct.error, "Aufrufe nicht direkt eintragbar");
}

console.log("5) Like, Kommentar, Teilen, Speichern, Benachrichtigungen");
let commentB;
{
  const l = await B.sb.from("likes").insert({ post_id: postA, user_id: B.uid });
  check(!l.error, "Like");
  const l2 = await B.sb.from("likes").insert({ post_id: postA, user_id: B.uid });
  check(!!l2.error, "Doppel-Like nicht möglich");
  const lf = await B.sb.from("likes").insert({ post_id: postA, user_id: C.uid });
  check(!!lf.error, "Like im Namen eines anderen verboten");
  check(sql(`select like_count from posts where id='${postA}'`) === "1" && sql(`select like_count from profiles where id='${A.uid}'`) === "1", "Like-Zähler an Beitrag und Profil");
  const c = await B.sb.from("comments").insert({ post_id: postA, author_id: B.uid, body: "Starkes Video!" }).select("id").single();
  check(!c.error, "Kommentar geschrieben");
  commentB = c.data.id;
  const list = (await C.sb.rpc("post_comments", { p_post: postA })).data;
  check(list?.length === 1 && list[0].body === "Starkes Video!" && list[0].is_mine === false, "Kommentare lesen");
  const delOther = await C.sb.from("comments").delete().eq("id", commentB).select("id");
  check(!delOther.error && delOther.data.length === 0, "Fremden Kommentar löschen: nicht möglich");
  const tmpC = await B.sb.from("comments").insert({ post_id: postA, author_id: B.uid, body: "wird gelöscht" }).select("id").single();
  const delOwn = await B.sb.from("comments").delete().eq("id", tmpC.data.id).select("id");
  check(delOwn.data?.length === 1 && sql(`select comment_count from posts where id='${postA}'`) === "1", "Eigenen Kommentar gelöscht, Zähler stimmt");
  await B.sb.rpc("report_share", { p_post: postA });
  await B.sb.rpc("report_share", { p_post: postA });
  check(sql(`select share_count from posts where id='${postA}'`) === "1", "Teilen zählt einmal pro Konto");
  const s = await B.sb.from("saves").insert({ post_id: postA, user_id: B.uid });
  check(!s.error && sql(`select save_count from posts where id='${postA}'`) === "1", "Speichern");
  const saved = (await B.sb.rpc("my_saved_posts", {})).data;
  check(saved?.includes(postA), "Gespeichert-Liste");
  const others = await C.sb.from("saves").select("*").eq("user_id", B.uid);
  check(others.data?.length === 0, "Gespeicherte anderer sind privat");
  const n = (await A.sb.rpc("my_notifications", {})).data || [];
  check(n.some((x) => x.type === "like") && n.some((x) => x.type === "kommentar" && x.comment_body === "Starkes Video!"), "Benachrichtigungen für Like und Kommentar");
  const nOther = await C.sb.from("notifications").select("*").eq("recipient_id", A.uid);
  check(nOther.data?.length === 0, "Fremde Benachrichtigungen nicht lesbar");
  const fake = await C.sb.from("notifications").insert({ recipient_id: A.uid, actor_id: C.uid, type: "like" });
  check(!!fake.error, "Benachrichtigungen nicht fälschbar");
  const un = await B.sb.from("likes").delete().eq("post_id", postA).eq("user_id", B.uid);
  check(!un.error && sql(`select like_count from posts where id='${postA}'`) === "0", "Like zurücknehmen");
  await B.sb.from("likes").insert({ post_id: postA, user_id: B.uid });
  check(sql(`select count(*) from notifications where type='like' and post_id='${postA}'`) === "1", "Like-Spam erzeugt keine Benachrichtigungs-Flut");
}

console.log("6) Folgen, Suche, Blockieren");
{
  const f = await B.sb.from("follows").insert({ follower_id: B.uid, followee_id: A.uid });
  check(!f.error, "Folgen");
  check(sql(`select follower_count from profiles where id='${A.uid}'`) === "1" && sql(`select following_count from profiles where id='${B.uid}'`) === "1", "Follower-Zähler");
  const self = await A.sb.from("follows").insert({ follower_id: A.uid, followee_id: A.uid });
  check(!!self.error, "Sich selbst folgen nicht möglich");
  const n = (await A.sb.rpc("my_notifications", {})).data || [];
  check(n.some((x) => x.type === "folgen" && x.actor_id === B.uid), "Benachrichtigung „neuer Follower“");
  const pv = (await B.sb.rpc("profile_view", { p_username: A.username })).data?.[0];
  check(pv?.i_follow === true && pv.follower_count === 1, "Profil zeigt „Du folgst“");
  const su = (await C.sb.rpc("search_users", { p_q: A.username.slice(0, 5) })).data || [];
  check(su.some((u) => u.id === A.uid), "Nutzersuche");
  const sh = (await C.sb.rpc("search_hashtags", { p_q: "#bearb" })).data || [];
  check(sh.some((t) => t.tag === "bearbeitet"), "Hashtag-Suche");
  const bt = (await C.sb.rpc("posts_by_hashtag", { p_tag: "bearbeitet" })).data || [];
  check(bt.includes(postA), "Beiträge zu einem Hashtag");
  // C blockiert A
  const b = await C.sb.from("blocks").insert({ blocker_id: C.uid, blocked_id: A.uid });
  check(!b.error, "Blockieren");
  check(!(await feedIds(C)).includes(postA) && !(await feedIds(C, "feed_new_here")).includes(postA), "Blockierter Creator verschwindet aus den Feeds");
  check(((await C.sb.rpc("search_users", { p_q: A.username })).data || []).length === 0, "… und aus der Suche");
  const cPost = await postVideo(C, "Von Carl #carl");
  await expectError(A.sb.from("comments").insert({ post_id: cPost, author_id: A.uid, body: "Hallo" }), "Nicht möglich", "Blockierter kann nicht kommentieren");
  await expectError(A.sb.from("follows").insert({ follower_id: A.uid, followee_id: C.uid }), "Nicht möglich", "Blockierter kann nicht folgen");
  const pvA = (await A.sb.rpc("profile_view", { p_username: C.username })).data || [];
  check(pvA.length === 0, "Blockierter sieht das Profil nicht");
  await C.sb.from("blocks").delete().eq("blocker_id", C.uid).eq("blocked_id", A.uid);
  check((await feedIds(C)).includes(postA), "Nach Entblocken wieder sichtbar");
  const uf = await B.sb.from("follows").delete().eq("follower_id", B.uid).eq("followee_id", A.uid);
  check(!uf.error && sql(`select follower_count from profiles where id='${A.uid}'`) === "0", "Entfolgen");
}

console.log("7) Melden");
let reportId;
{
  const r = await B.sb.from("reports").insert({ reporter_id: B.uid, target_type: "beitrag", post_id: postA, reason: "minderjaehrige", details: "Test-Meldung" });
  check(!r.error, "Beitrag melden");
  const r2 = await B.sb.from("reports").insert({ reporter_id: B.uid, target_type: "beitrag", post_id: postA, reason: "spam" });
  check(!!r2.error, "Denselben Beitrag nicht doppelt melden");
  const rc = await C.sb.from("reports").insert({ reporter_id: C.uid, target_type: "kommentar", comment_id: commentB, reason: "belaestigung" });
  check(!rc.error, "Kommentar melden");
  const ru = await C.sb.from("reports").insert({ reporter_id: C.uid, target_type: "nutzer", user_id: B.uid, reason: "spam" });
  check(!ru.error, "Nutzer melden");
  const read = await B.sb.from("reports").select("*");
  check(!!read.error || read.data.length === 0, "Meldungen sind für Nutzer nicht lesbar");
  check(sql(`select priority from reports where post_id='${postA}' and reporter_id='${B.uid}'`) === "t", "Meldung wegen Minderjähriger hat Vorrang");
}

console.log("8) Admin: nur das Besitzer-Konto");
{
  await expectError(A.sb.rpc("admin_overview"), "Kein Zugriff", "Normaler Nutzer: kein Admin-Bereich");
  await expectError(A.sb.rpc("admin_ban_user", { p_user: B.uid, p_reason: "x" }), "Kein Zugriff", "Normaler Nutzer kann niemanden sperren");
  const own = await A.sb.from("app_owner").insert({ user_id: A.uid });
  check(!!own.error, "Sich selbst als Besitzer eintragen: verboten");
  const own2 = await A.sb.rpc("am_i_owner");
  check(own2.data === false, "Normaler Nutzer ist kein Besitzer");
  const rpcList = await A.sb.from("admin_log").select("*");
  check(!!rpcList.error, "Admin-Protokoll für Nutzer gesperrt");
  // Besitzer anlegen wie in der README (SQL im Dashboard)
  const O = await newAccount("besitzer", { profile: false });
  sql(`delete from public.app_owner; insert into public.app_owner (user_id) values ('${O.uid}');`);
  const op = await O.sb.rpc("create_profile", { p_username: "niyadim", p_display_name: "Niyadim", p_birth_date: "1995-01-01", p_bio: "Besitzer" });
  check(!op.error, "Besitzer darf „niyadim“ heißen" + (op.error ? " – " + op.error.message : ""));
  const second = sql(`select count(*) from public.app_owner`);
  check(second === "1", "Es gibt genau einen Besitzer");
  let dbl = "";
  try {
    sql(`insert into public.app_owner (user_id) values ('${A.uid}')`);
  } catch (e) {
    dbl = String(e.message);
  }
  check(dbl.includes("duplicate") || dbl.includes("doppelt"), "Ein zweiter Besitzer ist technisch unmöglich");
  check((await O.sb.rpc("am_i_owner")).data === true, "Besitzer erkannt");
  const oPost = await postVideo(O, "Willkommen bei FAME");
  const rows = (await B.sb.rpc("post_rows", { p_ids: [oPost, postA] })).data;
  check(rows.find((r) => r.id === oPost)?.author_is_owner === true && rows.find((r) => r.id === postA)?.author_is_owner === false, "Admin-Symbol nur beim Besitzer (Feed)");
  const pv = (await B.sb.rpc("profile_view", { p_username: "niyadim" })).data?.[0];
  check(pv?.is_owner === true, "Admin-Symbol im Profil");
  const srch = (await B.sb.rpc("search_users", { p_q: "niyadim" })).data || [];
  check(srch.length === 1 && srch[0].is_owner === true, "Admin-Symbol in der Suche");
  await O.sb.from("comments").insert({ post_id: postA, author_id: O.uid, body: "Gefällt mir!" });
  const cl = (await B.sb.rpc("post_comments", { p_post: postA })).data || [];
  check(cl.find((c) => c.author_id === O.uid)?.author_is_owner === true && cl.filter((c) => c.author_is_owner).length === 1, "Admin-Symbol in Kommentaren nur beim Besitzer");
  const fakeOwner = await B.sb.from("profiles").update({ display_name: "Niyadim ✓" }).eq("id", B.uid);
  check(!!fakeOwner.error, "Niemand anderes kann sich „Niyadim“ nennen");
  await expectError(B.sb.from("blocks").insert({ blocker_id: B.uid, blocked_id: O.uid }), "nicht blockiert", "Besitzer kann nicht blockiert werden");
  const ov = (await O.sb.rpc("admin_overview")).data?.[0];
  check(ov && ov.open_reports >= 3 && ov.priority_reports >= 1, "Admin-Übersicht mit offenen Meldungen");
  const users = (await O.sb.rpc("admin_users", { p_q: "" })).data || [];
  check(users.some((u) => u.email === A.email), "Admin sieht Nutzer (mit E-Mail)");
  const reps = (await O.sb.rpc("admin_reports", { p_status: "offen" })).data || [];
  check(reps.length >= 3 && reps[0].priority === true, "Admin sieht Meldungen, wichtige zuerst");
  check((await O.sb.rpc("admin_posts", { p_status: "alle" })).data?.length >= 2, "Admin sieht Beiträge");
  check((await O.sb.rpc("admin_comments", {})).data?.length >= 1, "Admin sieht Kommentare");
  // Inhalt entfernen
  const rm = await O.sb.rpc("admin_remove_post", { p_post: postA, p_reason: "Test: Regelverstoß" });
  check(!rm.error && rm.data?.[0]?.media_path, "Beitrag entfernt");
  const del = await O.sb.storage.from("medien").remove([rm.data[0].media_path, rm.data[0].thumb_path]);
  check(!del.error && del.data?.length === 2, "Admin löscht die Dateien des entfernten Beitrags");
  await O.sb.rpc("admin_log_file_delete", { p_paths: [rm.data[0].media_path] });
  check(!(await feedIds(B)).includes(postA) && ((await B.sb.rpc("post_rows", { p_ids: [postA] })).data || []).length === 0, "Entfernter Beitrag ist für alle weg");
  check(sql(`select count(*) from reports where post_id='${postA}' and status='offen'`) === "0", "Zugehörige Meldungen erledigt");
  const rc = await O.sb.rpc("admin_remove_comment", { p_comment: commentB, p_reason: "Test" });
  check(!rc.error, "Kommentar entfernt");
  // Konto sperren
  const bn = await O.sb.rpc("admin_ban_user", { p_user: C.uid, p_reason: "Test-Sperre" });
  check(!bn.error, "Konto gesperrt" + (bn.error ? " – " + bn.error.message : ""));
  const login = await client().auth.signInWithPassword({ email: C.email, password: C.password });
  check(!!login.error, "Gesperrtes Konto kann sich nicht anmelden");
  await expectError(C.sb.from("comments").insert({ post_id: oPost, author_id: C.uid, body: "spam" }), null, "Gesperrtes Konto kann nichts mehr schreiben");
  const unb = await O.sb.rpc("admin_unban_user", { p_user: C.uid });
  const login2 = await client().auth.signInWithPassword({ email: C.email, password: C.password });
  check(!unb.error && !login2.error, "Entsperren");
  await expectError(O.sb.rpc("admin_ban_user", { p_user: O.uid, p_reason: "x" }), "Besitzer", "Besitzer kann sich nicht selbst sperren");
  const log = (await O.sb.rpc("admin_log_list", {})).data || [];
  const acts = log.map((l) => l.action);
  check(["beitrag_entfernt", "kommentar_entfernt", "konto_gesperrt", "konto_entsperrt", "dateien_geloescht"].every((a) => acts.includes(a)), "Jede Admin-Aktion steht im Protokoll");
  await expectError(O.sb.rpc("delete_my_account"), "Besitzer", "Besitzer-Konto nicht versehentlich löschbar");
  globalThis.O = O;
}

console.log("9) Konto löschen");
{
  const D = await newAccount("dora");
  const dp = await postVideo(D, "Bald weg");
  const files = (await D.sb.storage.from("medien").list(D.uid)).data || [];
  check(files.length === 2, "Eigene Dateien auflisten");
  const rmF = await D.sb.storage.from("medien").remove(files.map((f) => `${D.uid}/${f.name}`));
  check(!rmF.error, "Eigene Dateien gelöscht");
  const del = await D.sb.rpc("delete_my_account");
  check(!del.error, "Konto gelöscht" + (del.error ? " – " + del.error.message : ""));
  check(sql(`select count(*) from auth.users where id='${D.uid}'`) === "0" && sql(`select count(*) from profiles where id='${D.uid}'`) === "0" && sql(`select count(*) from posts where id='${dp}'`) === "0", "Konto, Profil und Beiträge sind weg");
  const login = await client().auth.signInWithPassword({ email: D.email, password: D.password });
  check(!!login.error, "Gelöschtes Konto kann sich nicht mehr anmelden");
}

console.log("10) Faire Verteilung");
{
  // Großer Account mit vielen Videos, mehrere kleine Creator
  const big = await newAccount("gross");
  sql(`update public.profiles set follower_count = 250000 where id = '${big.uid}'`);
  const bigPosts = [];
  for (let i = 0; i < 6; i++) bigPosts.push(await postVideo(big, "Großer Creator " + i));
  sql(`update public.posts set verteilung='wachsend', stage=4, score=0.9 where author_id='${big.uid}'`);
  const small = [];
  for (let i = 0; i < 3; i++) {
    const s = await newAccount("klein" + i);
    small.push({ acc: s, post: await postVideo(s, "Kleiner Creator " + i) });
  }
  const viewer = await newAccount("zuschauer");
  const feed = (await viewer.sb.rpc("feed_for_you", { p_limit: 10, p_exclude: [] })).data || [];
  const rows = (await viewer.sb.rpc("post_rows", { p_ids: feed })).data || [];
  const perAuthor = {};
  rows.forEach((r) => (perAuthor[r.author_id] = (perAuthor[r.author_id] || 0) + 1));
  check(Math.max(...Object.values(perAuthor)) <= 2, "Höchstens 2 Beiträge pro Creator auf einer Feed-Seite");
  check(small.every((s) => feed.includes(s.post)), "Alle neuen Videos kleiner Creator sind dabei");
  check(rows.filter((r) => r.author_followers < 1000).length >= 3, "Mindestens 30 % der Seite von kleinen Creators");
  const nh = (await viewer.sb.rpc("feed_new_here", { p_limit: 30, p_exclude: [] })).data || [];
  check(!bigPosts.some((p) => nh.includes(p)), "„Neu hier“ zeigt keine großen Accounts");
  // Stufen: 30 Aufrufe, gut angekommen → nächste Stufe; schlecht → ruhend, nächstes Video wieder fair
  const good = small[0].post, bad = small[1].post;
  sql(`update public.posts set view_count=30, complete_count=21, like_count=6, share_count=1 where id='${good}'; select public.evaluate_post('${good}');`);
  sql(`update public.posts set view_count=30, complete_count=2 where id='${bad}'; select public.evaluate_post('${bad}');`);
  check(sql(`select verteilung||stage from posts where id='${good}'`) === "wachsend1", "Gut angekommen → wird mehr Leuten gezeigt");
  check(sql(`select verteilung||stage from posts where id='${bad}'`) === "ruhend0", "Nicht so gut → ruht (keine Strafe)");
  const next = await postVideo(small[1].acc, "Neuer Versuch");
  check(sql(`select verteilung from posts where id='${next}'`) === "test" && (await feedIds(viewer)).includes(next), "Nächstes Video bekommt wieder eine volle Testgruppe");
}

console.log("11) Spam-Schutz und Statistik");
{
  const S = await newAccount("spam");
  const target = await postVideo(globalThis.O, "Ziel");
  let blocked = false;
  for (let i = 0; i < 8; i++) {
    const r = await S.sb.from("comments").insert({ post_id: target, author_id: S.uid, body: "spam " + i });
    if (r.error && r.error.message.includes("Zu viele")) blocked = true;
  }
  check(blocked, "Zu viele Kommentare pro Minute werden gebremst");
  const st = (await globalThis.O.sb.rpc("my_stats")).data?.[0];
  check(st && st.posts >= 2 && "views" in st && "new_followers_7d" in st, "Creator-Statistik (Summen)");
  const ps = (await globalThis.O.sb.rpc("my_post_stats", {})).data || [];
  check(ps.length >= 2 && "complete_count" in ps[0], "Creator-Statistik je Beitrag");
}

fs.rmSync(tmp, { recursive: true, force: true });
done();
