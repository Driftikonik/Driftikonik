// Gemeinsame Helfer für die automatischen Tests gegen die lokale Supabase.
// Liest Adresse und öffentlichen Schlüssel aus `supabase status` (nie fest im Code).
import { execFileSync } from "node:child_process";
import zlib from "node:zlib";
import { createClient } from "@supabase/supabase-js";

const CLI = process.env.SUPABASE_CLI || "supabase";
let cached = null;
export function localEnv() {
  if (cached) return cached;
  const out = execFileSync(CLI, ["status", "-o", "json"], { cwd: new URL("..", import.meta.url).pathname, stdio: ["ignore", "pipe", "ignore"] }).toString();
  const j = JSON.parse(out.slice(out.indexOf("{")));
  cached = { url: j.API_URL, anon: j.PUBLISHABLE_KEY || j.ANON_KEY, dbUrl: j.DB_URL };
  return cached;
}
export function client() {
  const { url, anon } = localEnv();
  return createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
}
const MAILS = process.env.MAIL_SINK || "http://127.0.0.1:2526";
export async function latestCode(email, after = 0) {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILS}/mails?to=${encodeURIComponent(email.toLowerCase())}`);
    const list = (await r.json()).filter((m) => m.at >= after);
    const m = list[list.length - 1];
    const code = m && (m.body.match(/>(\d{6})</) || [])[1];
    if (code) return code;
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error("Kein Code für " + email + " im Test-Postkasten");
}
let failures = 0;
export function check(cond, label) {
  if (cond) console.log("  ✓ " + label);
  else {
    failures++;
    console.log("  ✗ " + label);
  }
}
export async function expectError(promiseOrFn, includes, label) {
  let err = null;
  try {
    const r = await (typeof promiseOrFn === "function" ? promiseOrFn() : promiseOrFn);
    if (r && r.error) err = r.error;
  } catch (e) {
    err = e;
  }
  const msg = err ? String(err.message || err) : "";
  check(!!err && (!includes || msg.includes(includes)), `${label}${err ? "" : " (KEIN Fehler!)"}${err && includes && !msg.includes(includes) ? " – Meldung war: " + msg : ""}`);
}
export function done() {
  console.log(failures ? `\n${failures} Prüfung(en) FEHLGESCHLAGEN` : "\nAlle Prüfungen bestanden.");
  process.exit(failures ? 1 : 0);
}
export const uniq = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Echtes Konto anlegen: registrieren, Code aus der E-Mail lesen, bestätigen
export async function newAccount(prefix = "test", { profile = true, birth = "1999-05-05", username } = {}) {
  const sb = client();
  const email = `${prefix}-${uniq()}@fame.test`;
  const password = "Testpass" + Math.floor(Math.random() * 1e6);
  const t0 = Date.now() - 1000;
  const { error } = await sb.auth.signUp({ email, password });
  if (error) throw new Error("Registrierung: " + error.message);
  const code = await latestCode(email, t0);
  const v = await sb.auth.verifyOtp({ email, token: code, type: "signup" });
  if (v.error) throw new Error("Bestätigung: " + v.error.message);
  const uid = v.data.user.id;
  let uname = username || (prefix.replace(/[^a-z0-9]/g, "") + uniq()).slice(0, 20);
  if (profile) {
    const r = await sb.rpc("create_profile", { p_username: uname, p_display_name: prefix + " Test", p_birth_date: birth, p_bio: "", p_interests: ["musik"] });
    if (r.error) throw new Error("Profil: " + r.error.message);
  }
  return { sb, email, password, uid, username: uname };
}

// Kleine echte Testdateien
export function tinyPng(seed = 1) {
  // 1×1-PNG mit wechselnder Farbe (andere Prüfsumme je seed)
  const raw = Buffer.from([0, seed & 255, (seed * 7) & 255, (seed * 13) & 255]);
  const idat = zlib.deflateSync(raw);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}
function crc32(buf) {
  let c,
    crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return crc ^ 0xffffffff;
}
