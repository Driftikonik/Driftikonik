// Teilt supabase/setup.sql in kleine Stücke (supabase/handy/teil-N.sql),
// damit man sie auch am Handy in den SQL Editor von Supabase kopieren kann.
// Lange Texte bringen das Eingabefeld dort am Handy zum Einfrieren.
//
// Geschnitten wird nur zwischen zwei vollständigen Befehlen, nie mitten in
// einer Funktion. Die Stücke müssen der Reihe nach ausgeführt werden.
// Zusammen ergeben sie genau den Inhalt von setup.sql.
//
// Start: node tools/split-setup.mjs        (nach jeder Änderung an setup.sql)
// Prüfen: node tools/split-setup.mjs --check   (Fehler, wenn die Stücke veraltet sind)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "supabase", "setup.sql");
const outDir = join(root, "supabase", "handy");
const MAX = 12_000; // Zeichen pro Stück: am Handy noch gut kopier- und einfügbar

const text = readFileSync(src, "utf8");
const lines = text.split("\n");

// 1) In Einheiten zerlegen: Eine Einheit endet mit einer Zeile, die auf „;“
//    endet und nicht innerhalb eines $$-Funktionskörpers liegt.
const units = [];
let cur = [];
let inBody = false;
for (const line of lines) {
  cur.push(line);
  const marks = line.match(/\$\$/g)?.length ?? 0;
  if (marks % 2 === 1) inBody = !inBody;
  const code = line.replace(/--.*$/, "").trimEnd();
  if (!inBody && code.endsWith(";")) {
    units.push(cur.join("\n") + "\n");
    cur = [];
  }
}
if (inBody) throw new Error("setup.sql: Ein $$-Block ist nicht geschlossen.");
const tail = cur.join("\n");

// 2) Einheiten der Reihe nach zu Stücken bis MAX Zeichen packen.
const parts = [];
let part = "";
for (const u of units) {
  if (part && part.length + u.length > MAX) {
    parts.push(part);
    part = "";
  }
  part += u;
}
part += tail;
if (part.trim()) parts.push(part);
if (parts.join("") !== text) throw new Error("Interner Fehler: Die Stücke ergeben nicht die ganze Datei.");

const n = parts.length;
const head = (i) =>
  `-- Präsidenten-Simulator Datenbank · Teil ${i} von ${n}\n` +
  `-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil ${n}.\n` +
  `-- Automatisch aus supabase/setup.sql erzeugt (tools/split-setup.mjs). Nicht von Hand ändern.\n\n`;
const files = parts.map((p, i) => [`teil-${i + 1}.sql`, head(i + 1) + p.replace(/^\n+/, "")]);

if (process.argv.includes("--check")) {
  const have = existsSync(outDir) ? readdirSync(outDir).filter((f) => f.endsWith(".sql")).sort() : [];
  const want = files.map(([f]) => f).sort();
  const stale =
    have.join() !== want.join() || files.some(([f, c]) => readFileSync(join(outDir, f), "utf8") !== c);
  if (stale) {
    console.error("supabase/handy/ ist veraltet. Bitte ausführen: node tools/split-setup.mjs");
    process.exit(1);
  }
  console.log(`supabase/handy/ ist aktuell (${n} Teile).`);
} else {
  mkdirSync(outDir, { recursive: true });
  for (const f of readdirSync(outDir)) if (/^teil-\d+\.sql$/.test(f)) rmSync(join(outDir, f));
  for (const [f, c] of files) writeFileSync(join(outDir, f), c);
  for (const [f, c] of files) console.log(`${f}: ${c.length} Zeichen`);
}
