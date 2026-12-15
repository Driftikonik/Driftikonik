// Build: bündelt React + Spiel in eine Datei (Artifact) und erzeugt die installierbare PWA in dist/pwa.
// Spieleentwickler: Niyadim
import { build } from "esbuild";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, "dist");
const pwaDir = path.join(out, "pwa");
fs.mkdirSync(pwaDir, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

// Online-Modus: öffentliche Supabase-Client-Daten (Project URL + anon/Publishable Key) fest in der App.
// Quelle: Umgebungsvariablen SUPABASE_URL / SUPABASE_ANON_KEY, sonst supabase/public-client.json.
// Beide Werte sind öffentlich (sie stecken in jeder App). NIEMALS einen geheimen Schlüssel
// (service_role oder sb_secret_…) eintragen – der Build bricht dann ab.
const pubFile = path.join(root, "supabase", "public-client.json");
const pub = fs.existsSync(pubFile) ? JSON.parse(fs.readFileSync(pubFile, "utf8")) : {};
const SB_URL = String(process.env.SUPABASE_URL ?? pub.url ?? "").trim();
const SB_KEY = String(process.env.SUPABASE_ANON_KEY ?? pub.anonKey ?? "").trim();
if (SB_KEY) {
  if (/^sb_secret_/i.test(SB_KEY)) throw new Error("Abbruch: Das ist ein GEHEIMER Supabase-Schlüssel (sb_secret_…). In die App gehört nur der öffentliche Publishable/anon-Key.");
  if (SB_KEY.startsWith("eyJ")) {
    let role = "";
    try {
      role = JSON.parse(Buffer.from(SB_KEY.split(".")[1], "base64url").toString("utf8")).role;
    } catch {
      throw new Error("Abbruch: Der Supabase-Schlüssel ist beschädigt (kein gültiges Token).");
    }
    if (role !== "anon") throw new Error(`Abbruch: Der Supabase-Schlüssel hat die Rolle „${role}“. In die App gehört nur der öffentliche anon-Key, nie service_role.`);
  } else if (!/^sb_publishable_/i.test(SB_KEY)) throw new Error("Abbruch: Unbekannter Supabase-Schlüssel. Erlaubt: anon-Key (eyJ…) oder Publishable Key (sb_publishable_…).");
}
if (SB_URL && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(SB_URL) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(SB_URL)) throw new Error("Abbruch: SUPABASE_URL sieht nicht wie eine Supabase-Projektadresse aus (https://<projekt>.supabase.co).");
if (process.env.REQUIRE_ONLINE && (!SB_URL || !SB_KEY)) throw new Error("Abbruch: Für diesen Build fehlen Supabase-URL oder öffentlicher Schlüssel.");
const SB_DEFINE = { __SUPABASE_URL__: JSON.stringify(SB_URL.replace(/\/$/, "")), __SUPABASE_ANON_KEY__: JSON.stringify(SB_KEY) };

const res = await build({
  entryPoints: [path.join(root, "src/main.jsx")],
  bundle: true,
  minify: !process.env.NOMIN,
  format: "iife",
  target: ["es2020", "safari15", "chrome100"],
  write: false,
  jsx: "automatic",
  // Online-Modus: Supabase-Zugang kann zur Build-Zeit gesetzt werden (SUPABASE_URL, SUPABASE_ANON_KEY)
  define: { "process.env.NODE_ENV": '"production"', ...SB_DEFINE },
  legalComments: "none",
  logLevel: "warning",
});
const code = res.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

execSync("npx tailwindcss -c tailwind.config.cjs -i src/styles.css -o dist/app.css --minify", { cwd: root, stdio: "pipe" });
const css = fs.readFileSync(path.join(out, "app.css"), "utf8");

const TITLE = "Präsidenten-Simulator";
// Link-Vorschau (WhatsApp, Instagram, TikTok, Discord …). Viele Dienste zeigen das Bild nur mit voller
// Adresse – daher beim Veröffentlichen bauen mit: SITE_URL=https://dein-name.netlify.app node build.mjs
const SITE = (process.env.SITE_URL || "").replace(/\/?$/, (process.env.SITE_URL ? "/" : ""));
const OG = [
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="Präsidenten-Simulator">',
  '<meta property="og:locale" content="de_DE">',
  '<meta property="og:title" content="Präsidenten-Simulator – vom Bürgergeld zum Präsidenten">',
  '<meta property="og:description" content="Kostenlos im Browser spielen, auch auf dem iPhone: Starte ganz unten und arbeite dich bis ins Präsidialamt hoch.">',
  `<meta property="og:image" content="${SITE}og-vorschau.jpg">`,
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  '<meta property="og:image:alt" content="Präsidenten-Simulator: die 3D-Stadt Kesselbach">',
  SITE ? `<meta property="og:url" content="${SITE}">` : "",
  '<meta name="twitter:card" content="summary_large_image">',
].filter(Boolean).join("\n");
const DESC = "Präsidenten- und Lebenssimulator: vom Bürgergeld-Antrag bis ins Präsidialamt. Spieleentwickler: Niyadim.";
const FONTS =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500;700&display=swap">';

// 1) Artifact (claude.ai): nur Seiteninhalt, der Rahmen kommt vom Host
const artifact = `<title>${TITLE}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="author" content="Niyadim">
${FONTS}
<style>${css}</style>
<div id="root"></div>
<script>${code}</script>
`;
fs.writeFileSync(path.join(out, "praesidenten-simulator.html"), artifact);

// 2) PWA / Capacitor
const pwa = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>${TITLE}</title>
<meta name="description" content="${DESC}">
<meta name="author" content="Niyadim">
${OG}
<meta name="theme-color" content="#0a0e16">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Präsident">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="apple-touch-icon" sizes="180x180" href="icons/apple-touch-icon.png">
<link rel="apple-touch-icon-precomposed" sizes="180x180" href="icons/apple-touch-icon.png">
<meta name="format-detection" content="telephone=no">
<meta name="screen-orientation" content="landscape">
<meta name="x5-orientation" content="landscape">
${FONTS}
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}img{max-width:100%}[hidden]{display:none!important}${css}</style>
</head>
<body>
<div id="root"></div>
<script>window.__PWA__ = !window.Capacitor; window.__VERSION__ = ${JSON.stringify(pkg.version)};</script>
<script src="config.js"></script>
<script>${code}</script>
</body>
</html>
`;
fs.writeFileSync(path.join(pwaDir, "index.html"), pwa);

// statische Dateien kopieren (Icons, Manifest, Service Worker, eigene Assets)
fs.cpSync(path.join(root, "public"), pwaDir, { recursive: true });
const sw = fs.readFileSync(path.join(pwaDir, "sw.js"), "utf8").replace("__BUILD__", String(Date.now()));
fs.writeFileSync(path.join(pwaDir, "sw.js"), sw);
fs.rmSync(path.join(out, "app.css"));

// 3) Geschützte Admin-Seite (admin.html): eigenes kleines Bundle, gleiche config.js wie das Spiel.
//    Die Rechte prüft der Server (Admin-Konto + RLS) – die Seite selbst enthält keine Geheimnisse.
const adm = await build({
  entryPoints: [path.join(root, "src/adminpage/main.jsx")],
  bundle: true,
  minify: !process.env.NOMIN,
  format: "iife",
  target: ["es2020", "safari15", "chrome100"],
  write: false,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"', ...SB_DEFINE },
  legalComments: "none",
  logLevel: "warning",
});
const admCode = adm.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const admCss = fs.readFileSync(path.join(root, "src/adminpage/admin.css"), "utf8");
const admin = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Kesselbach · Admin</title>
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0a0e16">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
${FONTS}
<style>${admCss}</style>
</head>
<body>
<div id="root"></div>
<script>window.__VERSION__ = ${JSON.stringify(pkg.version)};</script>
<script src="config.js"></script>
<script>${admCode}</script>
</body>
</html>
`;
fs.writeFileSync(path.join(pwaDir, "admin.html"), admin);

const kb = (f) => Math.round(fs.statSync(f).size / 1024);
console.log(`Artifact: dist/praesidenten-simulator.html (${kb(path.join(out, "praesidenten-simulator.html"))} KB)`);
console.log(`PWA:      dist/pwa/index.html (${kb(path.join(pwaDir, "index.html"))} KB)`);
console.log(`Admin:    dist/pwa/admin.html (${kb(path.join(pwaDir, "admin.html"))} KB)`);
