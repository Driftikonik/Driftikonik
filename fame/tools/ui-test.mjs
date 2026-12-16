// Klick-Test der echten App (Web-Version) gegen die lokale Supabase.
// Alles läuft wie bei echten Nutzern: Registrierung mit E-Mail-Code, Upload, Feed, Likes …
// Voraussetzung: lokale Supabase läuft, Test-Postkasten läuft (tools/mail-sink.mjs),
// Web-Export liegt in WEB_DIR und wird auf WEB_URL ausgeliefert (tools/serve-web.mjs).
// Aufruf: SUPABASE_CLI=… WEB_URL=http://127.0.0.1:8091 SHOTS=ordner node tools/ui-test.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { check, done, latestCode, localEnv, newAccount, uniq } from "./lib.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const WEB = process.env.WEB_URL || "http://127.0.0.1:8091";
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), "fame-shots");
fs.mkdirSync(SHOTS, { recursive: true });
const env = localEnv();
const sql = (q) => execFileSync("psql", [env.dbUrl, "-tAc", q], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fame-ui-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeVideo(name, seconds, size = "360x640", color = "testsrc2") {
  const f = path.join(tmp, name);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", `${color}${color.includes("=") ? ":" : "="}size=${size}:rate=24`, "-f", "lavfi", "-i", "sine=frequency=440",
    "-t", String(seconds), "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-b:v", "300k", "-c:a", "libopus", "-shortest", f]);
  return f;
}
function makePhoto(name, source = "mandelbrot=size=1600x2000") {
  const f = path.join(tmp, name);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", source, "-frames:v", "1", f]);
  return f;
}

let shotNo = 0;
async function shot(p, name) {
  shotNo++;
  await sleep(700); // Einblend-Animationen abwarten
  await p.screenshot({ path: path.join(SHOTS, `${String(shotNo).padStart(2, "0")}-${name}.png`) });
}

const errors = [];
async function newPage(browser, { seed = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"] });
  if (seed) {
    await ctx.addInitScript(
      ([url, key]) => localStorage.setItem("fame.server.v1", JSON.stringify({ url, key })),
      [env.url, env.anon],
    );
  }
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const T = (p, id) => p.getByTestId(id);
async function visible(p, id, timeout = 15000) {
  try {
    await T(p, id).first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}
async function hasText(p, text, timeout = 15000) {
  try {
    await p.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}
async function confirmDialog(p, text) {
  await T(p, "dialog").waitFor({ state: "visible" });
  if (text !== undefined) await T(p, "dialog-input").fill(text);
  await T(p, "dialog-ok").click();
}
async function waitEnabled(p, id, timeout = 20000) {
  await p.waitForFunction((tid) => {
    const el = document.querySelector(`[data-testid="${tid}"]`);
    return el && el.getAttribute("aria-disabled") !== "true";
  }, id, { timeout });
}
async function login(p, email, password) {
  await p.goto(WEB);
  await T(p, "go-login").click();
  await T(p, "login-email").fill(email);
  await T(p, "login-password").fill(password);
  await T(p, "login-submit").click();
}
async function pick(p, buttonId, file) {
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), T(p, buttonId).click()]);
  await fc.setFiles(file);
}

// ------------------------------------------------------------------
console.log("Vorbereitung: Testdaten zurücksetzen, Testdateien erzeugen");
sql("delete from public.app_owner; delete from auth.users where email like '%@fame.test'; delete from public.challenge_results; delete from public.challenges;");
const video = makeVideo("clip.webm", 4);
const longVideo = makeVideo("lang.webm", 65, "144x256", "color=c=blue");
const photo = makePhoto("foto.png");
const tag = "fametest" + uniq().slice(0, 4);

const browser = await chromium.launch();

// ------------------------------------------------------------------
console.log("\n1) Server verbinden (erster Start der Test-App)");
{
  const p = await newPage(browser, { seed: false });
  await p.goto(WEB);
  check(await visible(p, "server-setup"), "Ohne eingebauten Server erscheint „Server verbinden“");
  await T(p, "server-url").fill(env.url);
  await T(p, "server-key").fill("sb_secret_abcdefghijklmnop");
  await T(p, "server-save").click();
  check(await hasText(p, "GEHEIMER Schlüssel"), "Geheimer Schlüssel wird abgelehnt");
  await T(p, "server-key").fill(env.anon);
  await T(p, "server-save").click();
  check(await visible(p, "welcome"), "Mit öffentlichem Schlüssel verbunden → Startseite");
  await shot(p, "willkommen");
  await T(p, "welcome-how").click();
  check((await visible(p, "how")) && (await hasText(p, "Ruhen ist keine Strafe")), "„So funktioniert FAME“ öffnet sich vor der Anmeldung");
  check(((await T(p, "how-ladder").innerText()).match(/[\d.]+/g) || []).join(" ") === "30 150 600 2.500 10.000", "Erklärseite nennt die echten Stufen 30 → 10.000");
  await shot(p, "so-funktioniert");
  await p.goBack();
  check(await visible(p, "welcome"), "Zurück zur Startseite");
  for (const seite of ["impressum", "datenschutz", "nutzungsbedingungen", "urheberrecht"]) {
    await p.goto(`${WEB}/rechtliches/${seite}`);
    check((await visible(p, "legal")) && (await hasText(p, "PLATZHALTER")), `Rechtstext-Seite „${seite}“ öffnet sich (als Platzhalter markiert)`);
  }
  // Die Community-Regeln sind fertige Hausregeln, kein Rechtstext-Platzhalter.
  await p.goto(`${WEB}/rechtliches/community-regeln`);
  check((await visible(p, "legal")) && (await hasText(p, "Sei respektvoll")), "Community-Regeln öffnen sich mit dem echten Regeltext");
  await p.context().close();
}

// ------------------------------------------------------------------
console.log("\n2) Registrierung über die Oberfläche (Creator A)");
const A = { email: `creator-${uniq()}@fame.test`, password: "Sommer2024a", username: "lena" + uniq().slice(0, 5) };
const pA = await newPage(browser);
{
  const p = pA;
  await p.goto(WEB);
  await T(p, "go-register").click();
  await T(p, "reg-email").fill(A.email);
  await T(p, "reg-password").fill("kurz1");
  check(await hasText(p, "Mindestens 8 Zeichen."), "Zu kurzes Passwort wird angezeigt");
  await T(p, "reg-password").fill(A.password);
  await T(p, "reg-password2").fill(A.password + "x");
  check(await hasText(p, "stimmen nicht überein"), "Unterschiedliche Passwörter werden erkannt");
  await T(p, "reg-password2").fill(A.password);
  check(await T(p, "reg-submit").isDisabled(), "Ohne Zustimmung zu den Regeln kein Absenden");
  await T(p, "reg-agree").click();
  const t0 = Date.now() - 1000;
  await T(p, "reg-submit").click();
  check(await visible(p, "confirm"), "Code-Seite erscheint");
  const resend = T(p, "confirm-resend");
  check((await resend.isDisabled()) && /\(\d+ s\)/.test(await resend.innerText()), "„Neuen Code senden“ erst nach Wartezeit (Countdown)");
  const code = await latestCode(A.email, t0);
  check(/^\d{6}$/.test(code), "Echte E-Mail mit 6-stelligem Code kam an");
  await T(p, "confirm-code").fill(code === "000000" ? "111111" : "000000");
  await T(p, "confirm-submit").click();
  check(await hasText(p, "Code ist falsch oder abgelaufen"), "Falscher Code → deutsche Fehlermeldung");
  await T(p, "confirm-code").fill(code);
  await T(p, "confirm-submit").click();
  check(await visible(p, "profile-setup"), "Nach Bestätigung → Profil einrichten");

  for (const bad of ["niyadim", "n1yad1m", "admin", "fame_team", "support"]) {
    await T(p, "username").fill(bad);
    check(await hasText(p, "geschützt", 8000), `Geschützter Name „${bad}“ wird abgelehnt`);
  }
  await T(p, "username").fill(A.username);
  check(await hasText(p, "✓ Verfügbar"), "Freier Benutzername wird live bestätigt");
  await T(p, "display-name").fill("Lena Test");
  const y = new Date().getFullYear() - 15;
  await T(p, "birth-day").fill("01");
  await T(p, "birth-month").fill("06");
  await T(p, "birth-year").fill(String(y));
  check(await hasText(p, "mindestens 16 Jahre"), "Unter 16 Jahren wird abgelehnt");
  check(await T(p, "setup-save").isDisabled(), "Speichern gesperrt bei unter 16");
  await T(p, "birth-year").fill("2001");
  await T(p, "bio").fill("Ich tanze gern.");
  await T(p, "interest-tanz").click();
  await T(p, "interest-musik").click();
  await shot(p, "profil-einrichten");
  await T(p, "setup-save").click();
  check(await visible(p, "feed-screen", 20000), "Profil gespeichert → Feed");
  check(sql(`select birth_date from public.profile_private pp join auth.users u on u.id = pp.user_id where u.email = '${A.email}'`) === "2001-06-01", "Geburtsdatum privat gespeichert");
  check(await hasText(p, "Noch nichts Neues"), "Leerer Feed zeigt verständlichen Hinweis");
}

// ------------------------------------------------------------------
console.log("\n3) Upload: zu langes Video, echtes Video, Foto, doppelter Upload");
{
  const p = pA;
  await T(p, "tab-upload").click();
  await pick(p, "pick-video", longVideo);
  check(await hasText(p, "höchstens 60 Sekunden"), "Video über 60 s → klare Meldung");
  await pick(p, "pick-video", video);
  check(await visible(p, "upload-thumb", 20000), "Vorschaubild wird automatisch erzeugt");
  check(await hasText(p, "Video · 0:04"), "Länge wird angezeigt");
  await T(p, "upload-caption").fill(`Mein erster Tanz #${tag} #musik`);
  check(await hasText(p, `#${tag}`), "Hashtags werden erkannt");
  await shot(p, "upload-vorschau");
  await T(p, "upload-submit").click();
  check(await visible(p, "upload-progress", 5000) || (await visible(p, "upload-done", 1000)), "Fortschrittsbalken erscheint");
  check(await visible(p, "upload-done", 30000), "Video veröffentlicht");
  await shot(p, "upload-fertig");
  const vrow = sql(`select kind || '|' || coalesce(thumb_path,'') || '|' || duration_ms || '|' || array_to_string(hashtags, ',') from public.posts p join auth.users u on u.id = p.author_id where u.email = '${A.email}' and kind='video'`);
  check(vrow.startsWith("video|") && vrow.includes(".jpg|") && vrow.includes(tag), "Video mit Vorschaubild, Länge und Hashtags in der Datenbank");
  const media = sql(`select media_path from public.posts p join auth.users u on u.id = p.author_id where u.email = '${A.email}' and kind='video'`);
  const r = await fetch(`${env.url}/storage/v1/object/public/medien/${media}`);
  check(r.ok && Number(r.headers.get("content-length")) > 1000, "Video-Datei liegt wirklich im Speicher (öffentlich abrufbar)");

  await T(p, "upload-again").click();
  await pick(p, "pick-photo", photo);
  await waitEnabled(p, "upload-submit");
  await T(p, "upload-caption").fill(`Sonnenuntergang #${tag}`);
  // Umfrage anhängen (neu in 0.2)
  await T(p, "poll-add").click();
  check(await visible(p, "poll-editor"), "Umfrage-Editor öffnet sich");
  await T(p, "poll-question").fill("Welcher Look ist besser?");
  await T(p, "poll-opt-0").fill("Hell");
  await T(p, "poll-opt-1").fill("hell");
  await T(p, "upload-submit").click();
  check(await hasText(p, "Zwei Antworten sind gleich"), "Gleiche Antworten werden vor dem Hochladen erkannt");
  await T(p, "poll-opt-1").fill("Dunkel");
  await T(p, "poll-add-option").click();
  await T(p, "poll-opt-2").fill("Beide");
  await shot(p, "upload-umfrage");
  await T(p, "upload-submit").click();
  check(await visible(p, "upload-done", 30000), "Foto veröffentlicht");
  const poll = sql(`select pl.question || '|' || array_to_string(pl.options, ',') from public.polls pl join public.posts p on p.id = pl.post_id join auth.users u on u.id = p.author_id where u.email = '${A.email}'`);
  check(poll === "Welcher Look ist besser?|Hell,Dunkel,Beide", `Umfrage mit 3 Antworten gespeichert (${poll})`);
  const w = Number(sql(`select width from public.posts p join auth.users u on u.id = p.author_id where u.email = '${A.email}' and kind='foto'`));
  check(w === 1080, `Foto wurde auf 1080 px verkleinert (ist ${w})`);

  await T(p, "upload-again").click();
  await pick(p, "pick-video", video);
  await T(p, "upload-thumb").waitFor({ timeout: 20000 });
  await waitEnabled(p, "upload-submit");
  await T(p, "upload-submit").click();
  check(await hasText(p, "schon einmal hochgeladen", 30000), "Doppelter Upload wird erkannt");
  const orphans = Number(sql(`select count(*) from storage.objects o join auth.users u on u.id::text = split_part(o.name, '/', 1) where u.email = '${A.email}' and o.bucket_id = 'medien'`));
  check(orphans === 3, `Abgelehnter Upload hinterlässt keine Datei-Leichen (${orphans} Dateien: Video, Vorschau, Foto)`);
  await T(p, "upload-reset").click();
}

// ------------------------------------------------------------------
console.log("\n4) Zuschauer B: Feed, Abspielen, Like, Kommentar, Speichern, Teilen, Folgen");
const B = await newAccount("zuschauer", { username: "max" + uniq().slice(0, 5) });
const pB = await newPage(browser);
const aId = sql(`select id from auth.users where email = '${A.email}'`);
const videoId = sql(`select id from public.posts where author_id = '${aId}' and kind = 'video'`);
const photoId = sql(`select id from public.posts where author_id = '${aId}' and kind = 'foto'`);
{
  const p = pB;
  await login(p, B.email, B.password);
  check(await visible(p, "feed-fuer-dich", 20000), "Anmeldung über die Oberfläche → Feed „Für dich“");
  check(await visible(p, `post-${videoId}`) || (await visible(p, `post-${photoId}`)), "Neuer Beitrag eines 0-Follower-Creators erscheint sofort");
  // Video zuerst anzeigen: per Hashtag-Seite wäre auch möglich, hier direkt per Link
  await p.goto(`${WEB}/beitrag/${videoId}`);
  check((await visible(p, "post-screen")) && (await visible(p, `post-${videoId}`)), "Beitrag per Link geöffnet (auch beim Kaltstart)");
  const box = await p.evaluate(() => { const v = document.querySelector("video"); const r = v.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  check(box.w >= 389 && box.h >= 700, `Video füllt den Bildschirm (${Math.round(box.w)}×${Math.round(box.h)})`);
  await sleep(2500);
  const vids = await p.evaluate(() => [...document.querySelectorAll("video")].map((v) => ({ paused: v.paused, t: v.currentTime, muted: v.muted })));
  check(vids.some((v) => !v.paused && v.t > 0.5), "Video spielt automatisch ab");
  await T(p, "video-tap").first().click();
  check(await visible(p, "paused-icon", 3000), "Tippen pausiert das Video");
  await T(p, "video-tap").first().click();
  await T(p, "rail-mute").first().click();
  const unmuted = await p.evaluate(() => [...document.querySelectorAll("video")].some((v) => !v.muted));
  check(unmuted, "Ton-Knopf schaltet den Ton ein");
  await sleep(2500);
  check((await visible(p, "test-pill")) && (await hasText(p, "Neu · Testgruppe")), "Hinweis „Neu · Testgruppe“ bei neuen Beiträgen");
  await T(p, "rail-like").first().click();
  check(await hasText(p, "Früher Tipp", 3000), "Erster Like in der Testgruppe erklärt den Entdecker-Tipp");
  await sleep(800);
  check(sql(`select like_count from public.posts where id = '${videoId}'`) === "1", "Like gespeichert (Zähler 1)");
  check((await T(p, "rail-like").first().innerText()).includes("1"), "Like-Zahl in der App aktualisiert");
  check(sql(`select in_test from public.likes where post_id = '${videoId}' and user_id = '${B.uid}'`) === "t", "Like zählt als früher Tipp (in der Testgruppe)");
  await T(p, "video-tap").first().dblclick();
  check(await visible(p, "heart-burst", 2000), "Doppeltippen zeigt ein großes Herz");
  await sleep(900);
  check(sql(`select like_count from public.posts where id = '${videoId}'`) === "1", "Doppeltippen entfernt kein Like (bleibt 1)");
  check(!(await visible(p, "paused-icon", 500)), "Doppeltippen pausiert das Video nicht");

  await T(p, "rail-comments").first().click();
  check(await visible(p, "comments-sheet"), "Kommentare öffnen sich");
  await T(p, "comments-list").waitFor({ timeout: 10000 });
  const cov = await p.evaluate(() => getComputedStyle(document.querySelector('[data-testid="comments-list"]')).overflowY);
  check(["auto", "scroll"].includes(cov), "Kommentar-Liste scrollt eigenständig (auch über dem Feed)");
  // Tastatur nachstellen: Das Fenster wird so klein wie über einer Handy-Tastatur.
  // Das Eingabefeld muss sichtbar bleiben und das Kommentar-Fenster darf nicht zugehen.
  await p.setViewportSize({ width: 390, height: 430 });
  await sleep(600);
  const inBox = await T(p, "comment-input").boundingBox();
  check(!!inBox && inBox.y >= 0 && inBox.y + inBox.height <= 430, `Eingabefeld bleibt über der Tastatur sichtbar (unten bei ${inBox ? Math.round(inBox.y + inBox.height) : "?"} von 430)`);
  await T(p, "comment-input").fill("Super Video! 🔥");
  await T(p, "comment-send").click();
  check(await hasText(p, "Super Video!"), "Kommentar erscheint");
  check(await T(p, "comments-sheet").isVisible(), "Kommentar-Fenster bleibt beim Schreiben offen");
  await p.setViewportSize({ width: 390, height: 844 });
  await sleep(600);
  await T(p, "comment-input").fill("Tippfehler-Kommentar");
  await T(p, "comment-send").click();
  await hasText(p, "Tippfehler-Kommentar");
  await shot(p, "kommentare");
  await T(p, "comment-delete").nth(1).click();
  await confirmDialog(p);
  await sleep(800);
  check(!(await p.getByText("Tippfehler-Kommentar").isVisible()), "Eigener Kommentar gelöscht");
  check(sql(`select comment_count from public.posts where id = '${videoId}'`) === "1", "Kommentar-Zähler stimmt (1)");
  await T(p, "sheet-close").first().click();

  await T(p, "rail-save").first().click();
  check(await hasText(p, "Gespeichert"), "Speichern bestätigt");
  await T(p, "rail-share").first().click();
  check(await hasText(p, "Link kopiert"), "Teilen kopiert den Link");
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  check(clip.includes(`beitrag/${videoId}`) && clip.includes("/storage/v1/object/public/medien/"), "Geteilter Text enthält App-Link und Video-Link");
  await T(p, "rail-follow").first().click();
  await sleep(800);
  check(sql(`select count(*) from public.follows where followee_id = '${aId}'`) === "1", "Folgen gespeichert");
  await shot(p, "feed-video");
  // Mit dem Zurück-Knopf der App verlassen → Aufruf wird gemeldet
  await T(p, "post-back").click();
  await sleep(1500);
  const views = Number(sql(`select view_count from public.posts where id = '${videoId}'`));
  check(views === 1, `Echter Aufruf gezählt (nach Zuschauen und Verlassen): ${views}`);
  const shares = Number(sql(`select share_count from public.posts where id = '${videoId}'`));
  check(shares === 1, "Teilen gezählt");
}

// ------------------------------------------------------------------
console.log("\n4b) Zuschauer B: Umfrage abstimmen, Foto per Doppeltippen liken");
{
  const p = pB;
  await p.goto(`${WEB}/beitrag/${photoId}`);
  check(await visible(p, "poll"), "Umfrage erscheint im Beitrag");
  check(await hasText(p, "Welcher Look ist besser?"), "Frage wird angezeigt");
  await T(p, "poll-option-1").click();
  check(await visible(p, "poll-result-1"), "Nach der Stimme erscheinen die Ergebnisse");
  await sleep(800);
  check((await T(p, "poll-result-1").innerText()).includes("100 %") && (await T(p, "poll-result-0").innerText()).includes("0 %"), "Prozente stimmen (Dunkel 100 %, Hell 0 %)");
  check(sql(`select count(*) || '|' || max(choice) from public.poll_votes where post_id = '${photoId}'`) === "1|2", "Stimme in der Datenbank gespeichert");
  const again = await B.sb.rpc("vote_poll", { p_post: photoId, p_choice: 1 });
  check(sql(`select count(*) from public.poll_votes where post_id = '${photoId}'`) === "1" && again.data?.mine === 2, "Zweite Stimme desselben Kontos wird nicht gezählt");
  await shot(p, "umfrage-ergebnis");
  await T(p, "photo-tap").first().dblclick();
  check(await visible(p, "heart-burst", 2000), "Doppeltippen auf ein Foto zeigt das Herz");
  await sleep(1200);
  check(sql(`select like_count from public.posts where id = '${photoId}'`) === "1", "Doppeltippen liked das Foto");
  check((await T(p, "rail-like").first().getAttribute("aria-label")) === "Like entfernen", "Like-Knopf zeigt „geliked“");
}

// ------------------------------------------------------------------
console.log("\n5) Wischen im Feed (Vollbild, nur sichtbares Video spielt)");
{
  // C lädt auch etwas hoch, damit der Feed mehrere Beiträge hat
  const C = await newAccount("creatorc", { username: "tom" + uniq().slice(0, 5) });
  const vfile = makeVideo("c.webm", 3, "360x640", "smptebars");
  const bytes = fs.readFileSync(vfile);
  const thumbBytes = fs.readFileSync(makePhoto("c-thumb.jpg"));
  const vp = `${C.uid}/${uniq()}.webm`;
  const tp = `${C.uid}/${uniq()}.jpg`;
  await C.sb.storage.from("medien").upload(tp, thumbBytes, { contentType: "image/jpeg" });
  await C.sb.storage.from("medien").upload(vp, bytes, { contentType: "video/webm" });
  const ins = await C.sb.from("posts").insert({ author_id: C.uid, kind: "video", media_path: vp, thumb_path: tp, width: 360, height: 640, duration_ms: 3000, content_hash: "x" + uniq(), caption: `Von Tom #${tag}` });
  check(!ins.error, "Zweiter Creator hat ein Video");
  globalThis.C = C;

  const p = pB;
  await p.goto(WEB);
  await T(p, "feed-fuer-dich").waitFor({ timeout: 20000 });
  await T(p, "feedtab-neu-hier").click();
  check(await visible(p, "feed-neu-hier"), "Reiter „Neu hier“ funktioniert");
  await sleep(1500);
  const before = await p.evaluate(() => document.querySelectorAll("video").length);
  await p.mouse.move(195, 400);
  await p.mouse.wheel(0, 844);
  await sleep(2000);
  const playing = await p.evaluate(() => [...document.querySelectorAll("video")].filter((v) => !v.paused).length);
  check(before >= 1 && playing <= 1, `Höchstens ein Video spielt gleichzeitig (${playing})`);
  await shot(p, "feed-neu-hier");
}

// ------------------------------------------------------------------
console.log("\n6) Suche, Hashtags, Profil");
{
  const p = pB;
  await T(p, "tab-search").click();
  await T(p, "search-input").fill(A.username.slice(0, 6));
  check(await visible(p, "search-user"), "Nutzer gefunden");
  await T(p, "search-user").first().click();
  check(await visible(p, "user-profile"), "Fremdes Profil öffnet sich");
  check(await hasText(p, "Folge ich"), "Profil zeigt „Folge ich“");
  check(await visible(p, "grid-item"), "Beiträge im Profil sichtbar");
  await shot(p, "profil-fremd");
  await T(p, "user-follow").click();
  await sleep(800);
  check(sql(`select count(*) from public.follows where followee_id = '${aId}'`) === "0", "Entfolgen funktioniert");
  await T(p, "user-follow").click();
  await sleep(800);
  check(sql(`select count(*) from public.follows where followee_id = '${aId}'`) === "1", "Wieder folgen funktioniert");
  await p.goBack();
  await T(p, "search-input").fill("#" + tag.slice(0, 6));
  check(await visible(p, "search-tag"), "Hashtag gefunden");
  await T(p, "search-tag").first().click();
  check(await visible(p, "hashtag"), "Hashtag-Seite öffnet sich");
  check((await T(p, "grid-item").count()) >= 2, "Hashtag-Seite zeigt Beiträge");
}

// ------------------------------------------------------------------
console.log("\n7) Melden und Blockieren");
{
  const p = pB;
  await p.goto(`${WEB}/beitrag/${photoId}`);
  await T(p, "rail-more").first().click();
  await T(p, "menu-report").click();
  await T(p, "reason-urheberrecht").click();
  await T(p, "report-details").fill("Das Foto ist von mir.");
  const ov = await p.evaluate(() => getComputedStyle(document.querySelector('[data-testid="report-list"]')).overflowY);
  check(["auto", "scroll"].includes(ov), "Liste im Melde-Fenster scrollt eigenständig (auch über dem Feed)");
  const sendBox = await T(p, "report-send").boundingBox();
  check(sendBox && sendBox.y + sendBox.height <= 844, "„Meldung senden“ ist ohne Scrollen sichtbar");
  await shot(p, "melden");
  await T(p, "report-send").click();
  check(await hasText(p, "Meldung wird geprüft"), "Meldung abgeschickt");
  await T(p, "rail-more").first().click();
  await T(p, "menu-report").click();
  await T(p, "reason-spam").click();
  await T(p, "report-send").click();
  check(await hasText(p, "bereits gemeldet"), "Doppelte Meldung wird freundlich abgelehnt");
  await T(p, "sheet-close").last().click();

  const C = globalThis.C;
  await p.goto(`${WEB}/nutzer/${C.username}`);
  await T(p, "user-menu").click();
  await T(p, "user-block").click();
  await confirmDialog(p);
  check(await hasText(p, "Du hast dieses Konto blockiert"), "Konto blockiert");
  const cPosts = await (await B.sb.rpc("feed_new_here", { p_limit: 30, p_exclude: [] })).data;
  const cPost = sql(`select id from public.posts where author_id = '${C.uid}'`);
  check(!cPosts.includes(cPost), "Blockiertes Konto verschwindet aus dem Feed");
  await p.goto(`${WEB}/blockiert`);
  check(await visible(p, "unblock"), "Blockierte Konten werden aufgelistet");
  await T(p, "unblock").click();
  check(await hasText(p, "Niemand blockiert"), "Blockierung aufgehoben");
}

// ------------------------------------------------------------------
console.log("\n8) Creator A: Benachrichtigungen (live), Statistik, Profil bearbeiten, Beitrag löschen");
{
  const p = pA;
  await p.goto(WEB);
  await T(p, "tab-activity").waitFor({ timeout: 20000 });
  const badge = await T(p, "tab-activity").innerText();
  check(/\d/.test(badge), `Zahl ungelesener Benachrichtigungen am Reiter (${badge.replace(/\s+/g, " ").trim()})`);
  await T(p, "tab-activity").click();
  check(await visible(p, "notif-like"), "Like-Benachrichtigung");
  check(await visible(p, "notif-kommentar"), "Kommentar-Benachrichtigung");
  check(await visible(p, "notif-folgen"), "Folgen-Benachrichtigung");
  await shot(p, "aktivitaet");
  // Live: neue Benachrichtigung kommt ohne Neuladen
  await T(p, "tab-me").click();
  await B.sb.from("comments").insert({ post_id: photoId, author_id: B.uid, body: "Live-Test" });
  let live = false;
  for (let i = 0; i < 20 && !live; i++) {
    await sleep(500);
    live = /1/.test(await T(p, "tab-activity").innerText());
  }
  check(live, "Neue Benachrichtigung erscheint live (ohne Neuladen)");

  await T(p, "me-stats").click();
  check(await visible(p, "stats"), "Statistik öffnet sich");
  const sv = Number((await T(p, "stat-views").innerText()).trim());
  check(sv >= 1 && String(sv) === sql(`select sum(view_count) from public.posts where author_id = '${aId}'`), `Statistik zeigt echte Aufrufe aus der Datenbank (${sv})`);
  check(await hasText(p, "Testgruppe"), "Statistik zeigt Verteilungs-Stufe");
  check((await visible(p, "stage-bar")) && (await hasText(p, "von 30 Aufrufen bis zur Auswertung")), "Fortschrittsbalken bis zur Auswertung der Testgruppe");
  await shot(p, "statistik");
  await p.goBack();

  await T(p, "me-edit").click();
  await T(p, "edit-bio").fill("Neue Bio ✨");
  await T(p, "edit-save").click();
  check(await hasText(p, "Neue Bio ✨"), "Profil bearbeitet");
  await shot(p, "profil-eigen");

  await T(p, "me-tab-beitraege").click();
  const count = await T(p, "grid-item").count();
  await T(p, "grid-item").first().click(); // neuester Beitrag = Foto
  check(await visible(p, "poll-result-1"), "Creator sieht die Ergebnisse der eigenen Umfrage sofort");
  check((await T(p, "poll-total").innerText()).includes("1 Stimme"), "Creator sieht die echte Stimmenzahl");
  await T(p, "rail-more").first().click();
  await T(p, "menu-delete").click();
  await confirmDialog(p);
  await sleep(1500);
  const left = Number(sql(`select count(*) from public.posts where author_id = '${aId}'`));
  check(count === 2 && left === 1, "Eigener Beitrag gelöscht");
  const files = Number(sql(`select count(*) from storage.objects where bucket_id = 'medien' and split_part(name, '/', 1) = '${aId}'`));
  check(files === 2, `Datei des gelöschten Beitrags ist aus dem Speicher entfernt (${files} übrig: Video + Vorschau)`);
  await p.goto(`${WEB}/admin`);
  check(await hasText(p, "Kein Zugriff"), "Normales Konto: Admin-Bereich gesperrt");
}

// ------------------------------------------------------------------
console.log("\n8b) Durchbruch: A's Video schafft die Testgruppe, B wird Entdecker");
{
  // 28 Zuschauer werden in der Datenbank nachgestellt, der 30. schaut wirklich (echter Server-Weg)
  sql(`update public.posts set view_count = 29, complete_count = 25 where id = '${videoId}'`);
  const D = await newAccount("zuschauerd");
  const r = await D.sb.rpc("report_view", { p_post: videoId, p_watched_ms: 5000, p_completed: true });
  check(!r.error, "30. Aufruf gemeldet" + (r.error ? " – " + r.error.message : ""));
  check(sql(`select verteilung from public.posts where id = '${videoId}'`) === "wachsend", "Video hat die Testgruppe geschafft (wächst)");
  check(sql(`select count(*) from public.discoveries where post_id = '${videoId}' and user_id = '${B.uid}'`) === "1", "B ist als Entdecker eingetragen");

  await pA.goto(WEB);
  await T(pA, "tab-activity").click();
  check((await visible(pA, "notif-durchbruch")) && (await hasText(pA, "Durchbruch!")), "Creator A bekommt die Durchbruch-Meldung");
  await shot(pA, "aktivitaet-durchbruch");

  const p = pB;
  await p.goto(WEB);
  await T(p, "tab-activity").click();
  check((await visible(p, "notif-entdeckt")) && (await hasText(p, "Volltreffer")), "B bekommt die Volltreffer-Meldung");
  await shot(p, "aktivitaet-volltreffer");
  await T(p, "tab-me").click();
  check((await visible(p, "profile-discoveries")) && (await hasText(p, "1 Entdeckung")), "Stern-Zahl „1 Entdeckung“ im eigenen Profil");
  await T(p, "me-tab-entdeckt").click();
  check(await visible(p, "scout-card"), "Entdecker-Bilanz erscheint");
  check((await T(p, "scout-hits").innerText()).trim() === "1", "Bilanz: 1 Volltreffer");
  check((await T(p, "scout-quote").innerText()).trim() === "100 %", "Bilanz: Trefferquote 100 % (echte Zahl)");
  check((await T(p, "grid-item").count()) === 1, "Entdeckter Beitrag steht im Reiter „Entdeckt“");
  await shot(p, "profil-entdeckt");
  await pA.goto(`${WEB}/nutzer/${B.username}`);
  check((await visible(pA, "profile-discoveries")) && (await hasText(pA, "1 Entdeckung")), "Andere sehen die Entdeckungen im Profil");
  check((await T(pA, "profile-header").getByTestId("owner-badge").count()) === 0, "Stern ersetzt nie das Besitzer-Symbol");
}

// ------------------------------------------------------------------
console.log("\n9) Passwort vergessen (B)");
{
  const p = await newPage(browser);
  await p.goto(WEB);
  await T(p, "go-login").click();
  await T(p, "login-email").fill(B.email);
  await T(p, "login-password").fill("falsch123");
  await T(p, "login-submit").click();
  check(await hasText(p, "E-Mail oder Passwort ist falsch"), "Falsches Passwort → deutsche Meldung");
  await T(p, "go-forgot").click();
  await T(p, "forgot-email").fill(B.email);
  const t0 = Date.now() - 1000;
  await T(p, "forgot-send").click();
  check(await visible(p, "forgot-code"), "Code-Eingabe erscheint");
  const code = await latestCode(B.email, t0);
  await T(p, "forgot-code").fill(code);
  await T(p, "forgot-password").fill("NeuesPasswort9");
  await T(p, "forgot-save").click();
  check(await visible(p, "forgot-done", 20000), "Neues Passwort gespeichert");
  await T(p, "forgot-continue").click();
  check(await visible(p, "feed-screen", 20000), "Danach angemeldet im Feed");
  await T(p, "tab-me").click();
  await T(p, "me-settings").click();
  await T(p, "set-logout").click();
  await confirmDialog(p);
  check(await visible(p, "welcome"), "Abmelden → Startseite");
  await T(p, "go-login").click();
  await T(p, "login-email").fill(B.email);
  await T(p, "login-password").fill("NeuesPasswort9");
  await T(p, "login-submit").click();
  check(await visible(p, "feed-screen", 20000), "Anmeldung mit neuem Passwort klappt");
  await p.context().close();
}

// ------------------------------------------------------------------
console.log("\n10) Besitzer (Niyadim): Admin-Symbol und Admin-Bereich");
{
  const O = await newAccount("besitzer", { profile: false });
  globalThis.O = O;
  sql(`insert into public.app_owner (user_id) values ('${O.uid}')`);
  const r = await O.sb.rpc("create_profile", { p_username: "niyadim", p_display_name: "Niyadim", p_birth_date: "1995-01-01", p_bio: "Gründer", p_interests: [] });
  check(!r.error, "Besitzer-Konto darf den Namen „niyadim“ nutzen" + (r.error ? " – " + r.error.message : ""));
  await O.sb.from("comments").insert({ post_id: videoId, author_id: O.uid, body: "Willkommen bei FAME!" });

  // Andere sehen das Symbol neben dem Namen (Kommentar, Suche)
  const p = pB;
  await p.goto(`${WEB}/beitrag/${videoId}`);
  await T(p, "rail-comments").first().click();
  await hasText(p, "Willkommen bei FAME!");
  check((await T(p, "comments-sheet").getByTestId("owner-badge").count()) === 1, "Admin-Symbol neben dem Besitzer im Kommentar (nur 1×)");
  await shot(p, "kommentar-besitzer");
  await T(p, "sheet-close").first().click();
  await p.goto(WEB);
  await T(p, "tab-search").click();
  await T(p, "search-input").fill("niyadim");
  await T(p, "search-user").first().waitFor();
  check((await T(p, "search-user").first().getByTestId("owner-badge").count()) === 1, "Admin-Symbol in der Suche");
  await shot(p, "suche-besitzer");

  const po = await newPage(browser);
  await login(po, O.email, O.password);
  await T(po, "tab-me").click();
  await T(po, "profile-header").waitFor({ timeout: 15000 });
  check((await T(po, "profile-header").getByTestId("owner-badge").count()) === 1, "Besitzer sieht Symbol im eigenen Profil");
  await shot(po, "profil-besitzer");
  await T(po, "me-admin").click();
  check(await visible(po, "admin"), "Admin-Bereich öffnet sich");
  await T(po, "admin-tile-nutzer").first().waitFor({ timeout: 15000 });
  check((await T(po, "admin-update-needed").count()) === 0, "Kein Update-Hinweis, wenn der Server auf Version 2 ist");
  await shot(po, "admin-uebersicht");
  await T(po, "admin-sec-meldungen").click();
  check(await visible(po, "admin-report"), "Meldungen sichtbar");
  await shot(po, "admin-meldungen");

  // A lädt neu hoch, B meldet, Besitzer entfernt mit Datei-Löschung
  await T(po, "admin-sec-nutzer").click();
  check(await visible(po, "admin-user"), "Nutzerliste mit E-Mail (nur für Besitzer)");
  check(await hasText(po, A.email), "E-Mail-Adresse für Besitzer sichtbar");
  // C ist schon angemeldet, bevor die Sperre kommt
  const pc = await newPage(browser);
  await login(pc, globalThis.C.email, globalThis.C.password);
  await T(pc, "feed-fuer-dich").waitFor({ timeout: 20000 });
  await T(po, "admin-user-search").fill(globalThis.C.username);
  await sleep(1200);
  await T(po, "admin-ban-user").first().click();
  await confirmDialog(po, "Spam-Konto (Test)");
  await sleep(1200);
  check(sql(`select banned_at is not null from public.profiles where id = '${globalThis.C.uid}'`) === "t", "Konto gesperrt");
  await pc.reload();
  check(await visible(pc, "banned", 20000), "Angemeldeter gesperrter Nutzer sieht die Sperr-Seite");
  check(await hasText(pc, "Spam-Konto (Test)"), "Sperr-Seite nennt den Grund");
  await shot(pc, "gesperrt");
  await T(pc, "banned-logout").click();
  await T(pc, "go-login").click();
  await T(pc, "login-email").fill(globalThis.C.email);
  await T(pc, "login-password").fill(globalThis.C.password);
  await T(pc, "login-submit").click();
  check(await hasText(pc, "Konto ist gesperrt"), "Gesperrtes Konto kann sich nicht mehr anmelden");
  await pc.context().close();

  await T(po, "admin-sec-beitraege").click();
  await T(po, "admin-filter-aktiv").click();
  await T(po, "admin-post").first().waitFor();
  const before = Number(sql(`select count(*) from storage.objects where bucket_id = 'medien' and split_part(name, '/', 1) = '${aId}'`));
  await T(po, "admin-post").filter({ hasText: A.username }).getByTestId("admin-post-remove").first().click();
  await confirmDialog(po, "Verstoß gegen Regeln (Test)");
  await sleep(2000);
  check(sql(`select status from public.posts where id = '${videoId}'`) === "entfernt", "Besitzer hat Beitrag entfernt");
  const after = Number(sql(`select count(*) from storage.objects where bucket_id = 'medien' and split_part(name, '/', 1) = '${aId}'`));
  check(before === 2 && after === 0, "Dateien des entfernten Beitrags endgültig gelöscht");
  await T(po, "admin-sec-protokoll").click();
  check(await visible(po, "admin-log"), "Protokoll zeigt Admin-Aktionen");
  check(await hasText(po, "Konto gesperrt") && (await hasText(po, "Beitrag entfernt")) && (await hasText(po, "Dateien endgültig gelöscht")), "Jede Admin-Aktion ist protokolliert");
  await shot(po, "admin-protokoll");
  await po.context().close();
}

// ------------------------------------------------------------------
console.log("\n10b) Challenge der Woche: starten, mitmachen, beenden, Sieger");
{
  const O = globalThis.O;
  const po = await newPage(browser);
  await login(po, O.email, O.password);
  await T(po, "tab-me").click();
  await T(po, "me-admin").click();
  await T(po, "admin-sec-challenge").click();
  check(await visible(po, "admin-challenge-form"), "Admin: Formular „Neue Challenge starten“");
  await T(po, "admin-ch-title").fill("Zeig deinen Lieblingsort");
  await T(po, "admin-ch-tag").fill("#Lieblings ort");
  await T(po, "admin-ch-start").click();
  check(await hasText(po, "nur Buchstaben, Ziffern und _"), "Ungültiger Hashtag wird abgelehnt");
  await T(po, "admin-ch-tag").fill("#Lieblingsort");
  check(await hasText(po, "Wird zu #lieblingsort"), "Hashtag wird vereinheitlicht angezeigt");
  await T(po, "admin-ch-desc").fill("Ein Foto oder Video von deinem liebsten Platz.");
  await T(po, "admin-ch-days-7").click();
  await T(po, "admin-ch-start").click();
  await confirmDialog(po);
  check(await visible(po, "admin-challenge"), "Challenge gestartet und in der Liste");
  check(sql(`select hashtag || '|' || (ends_at - starts_at)::text from public.challenges`) === "lieblingsort|7 days", "Challenge mit 7 Tagen in der Datenbank");
  check(await hasText(po, "Es läuft gerade eine Challenge"), "Nur eine Challenge gleichzeitig");
  await shot(po, "admin-challenge");
  const chId = sql(`select id from public.challenges`);

  const p = pB;
  await p.goto(WEB);
  check(await visible(p, "feed-challenge", 20000), "Pokal oben im Feed");
  await T(p, "feed-challenge").click();
  check(await visible(p, "challenge-card"), "Challenge-Seite öffnet sich");
  check((await T(p, "challenge-entries").innerText()).includes("0 Beiträge"), "Echte Teilnehmerzahl (0)");
  check((await T(p, "challenge-time").innerText()).startsWith("Noch 6 Tage"), "Countdown läuft");
  await shot(p, "challenge-start");
  await T(p, "challenge-join").click();
  await pick(p, "pick-photo", makePhoto("lieblingsort.png", "testsrc2=size=1200x1600"));
  await waitEnabled(p, "upload-submit");
  await T(p, "upload-caption").fill("Mein Platz am See");
  await T(p, "upload-join-challenge").click();
  check((await T(p, "upload-caption").inputValue()) === "Mein Platz am See #lieblingsort", "„Mitmachen“ hängt den Hashtag an");
  check(await hasText(p, "Du machst bei #lieblingsort mit"), "Upload zeigt: Du machst mit");
  await shot(p, "upload-challenge");
  await T(p, "upload-submit").click();
  check(await visible(p, "upload-done", 30000), "Challenge-Beitrag veröffentlicht");
  await T(p, "upload-challenge").click();
  check(await visible(p, "challenge-card"), "Von dort direkt zur Challenge");
  check((await T(p, "challenge-entries").innerText()).includes("1 Beitrag · davon 1 von dir"), "Challenge zählt den Beitrag (1, davon 1 von dir)");
  await T(p, "challenge").last().getByTestId("grid-item").first().waitFor({ timeout: 15000 }).catch(() => {});
  check((await T(p, "challenge").last().getByTestId("grid-item").count()) === 1, "Beitrag steht in der Challenge");
  const entry = sql(`select id from public.posts where author_id = '${B.uid}'`);

  // 3 Aufrufe sind die Mindestzahl fürs Treppchen – hier in der Datenbank nachgestellt
  sql(`update public.posts set view_count = 3, complete_count = 3 where id = '${entry}'`);
  await po.reload();
  await T(po, "admin-sec-challenge").click();
  await T(po, "admin-ch-end").click();
  await confirmDialog(po);
  await sleep(1500);
  check(sql(`select place || '|' || post_id from public.challenge_results where challenge_id = '${chId}'`) === `1|${entry}`, "Beim Beenden wird Platz 1 ausgewertet");
  check(await visible(po, "admin-challenge-form"), "Danach kann eine neue Challenge starten");

  await p.goto(WEB);
  await T(p, "tab-activity").click();
  check((await visible(p, "notif-challenge")) && (await hasText(p, "Platz 1 bei #lieblingsort")), "Gewinner bekommt die Meldung „Platz 1“");
  await shot(p, "aktivitaet-challenge");
  await p.goto(`${WEB}/challenge/${chId}`);
  check(await visible(p, "challenge-podium"), "Siegertreppchen erscheint nach dem Ende");
  check(await visible(p, "podium-1"), "Platz 1 steht auf dem Treppchen");
  await shot(p, "challenge-sieger");
  await p.goto(WEB);
  await T(p, "tab-search").click();
  check((await visible(p, "search-challenge")) && (await hasText(p, "Gewinner ansehen")), "Suche zeigt die beendete Challenge");
  await T(po, "admin-sec-protokoll").click();
  check((await hasText(po, "Challenge gestartet")) && (await hasText(po, "Challenge beendet")), "Start und Ende stehen im Protokoll");
  await po.context().close();
}

// ------------------------------------------------------------------
console.log("\n11) Konto löschen (B)");
{
  const p = pB;
  await p.goto(WEB);
  await T(p, "tab-me").click();
  await T(p, "me-settings").click();
  await T(p, "set-delete").click();
  await confirmDialog(p, "falsch");
  check(await hasText(p, "Nicht gelöscht"), "Ohne „LÖSCHEN“ wird nichts gelöscht");
  await T(p, "set-delete").click();
  await confirmDialog(p, "LÖSCHEN");
  check(await visible(p, "welcome", 20000), "Konto gelöscht → Startseite");
  check(sql(`select count(*) from auth.users where email = '${B.email}'`) === "0", "Konto ist wirklich weg");
  check(sql(`select count(*) from public.likes where user_id = '${B.uid}'`) === "0", "Likes des Kontos sind weg");
}

await browser.close();
console.log(errors.length ? `\nJS-Fehler in der App:\n${[...new Set(errors)].join("\n")}` : "\nKeine JS-Fehler in der App.");
check(errors.length === 0, "Keine Programmfehler während des ganzen Tests");
fs.rmSync(tmp, { recursive: true, force: true });
done();
