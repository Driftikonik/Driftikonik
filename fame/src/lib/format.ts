// Kleine Helfer für Zahlen und Zeiten (deutsch)

export function num(n: number | null | undefined): string {
  const v = Number(n || 0);
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(".", ",") + " Mio.";
  if (v >= 10_000) return Math.round(v / 1000) + " Tsd.";
  return v.toLocaleString("de-DE");
}

export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "gerade eben";
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  if (s < 86400 * 7) {
    const d = Math.floor(s / 86400);
    return d === 1 ? "gestern" : `vor ${d} Tagen`;
  }
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });
}

export function duration(ms: number | null | undefined): string {
  const s = Math.round((ms || 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function pct(part: number, whole: number): string {
  if (!whole) return "–";
  return Math.round((part / whole) * 100) + " %";
}

export function mb(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

// Hashtags im Text erkennen (gleiche Regel wie auf dem Server)
export function hashtagsOf(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/#([\p{L}\p{N}_]{1,30})/gu)) out.add(m[1].toLowerCase());
  return [...out].slice(0, 10);
}

// Restzeit einer Challenge, z. B. „Noch 3 Tage 4 Std.“
export function timeLeft(endsAt: string, now = Date.now()): string {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return "Beendet";
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `Noch ${d} ${d === 1 ? "Tag" : "Tage"} ${h} Std.`;
  if (h > 0) return `Noch ${h} Std. ${m} Min.`;
  return `Noch ${Math.max(1, m)} Min.`;
}
