// Kleine Helfer: Zufall, Formatierung, Kalender, IBAN und Steuer-ID.

export const rnd = (a, b) => a + Math.random() * (b - a);
export const rint = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const chance = (p) => Math.random() < p;
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
// Durchmischer (fmix32 aus MurmurHash3): verteilt kleine Unterschiede über alle Bits.
// Ohne ihn ergaben „buerger0“ … „buerger9“ fast gleiche Zahlen – alle Passanten waren
// gleich alte Frauen mit derselben Frisur und demselben Oberteil.
export function mixHash(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
export const round2 = (v) => Math.round(v * 100) / 100;

export function wpick(items, weight) {
  const ws = items.map((it) => Math.max(0, weight(it) || 0));
  const total = ws.reduce((s, w) => s + w, 0);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

let seq = 0;
export const uid = () => Date.now().toString(36) + "-" + (seq++).toString(36) + Math.floor(Math.random() * 1e4).toString(36);

const eur0 = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0, minimumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 2 });
export const fmtEUR = (v, cents = false) => (cents ? eur2 : eur0).format(v || 0);
export const fmtNum = (v, d = 0) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d }).format(v || 0);
export const fmtSigned = (v, d = 0) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fmtNum(Math.abs(v), d);
// „1 Mahlzeit“ statt „1 Mahlzeiten“: Zahl mit passender Einzahl/Mehrzahl.
export const plural = (n, one, many) => `${n} ${Math.abs(Number(n)) === 1 ? one : many}`;
export function fmtBig(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return fmtNum(v / 1e6, 2) + " Mio. €";
  if (a >= 1e4) return fmtNum(v / 1e3, 1) + " Tsd. €";
  return fmtEUR(v);
}

// Kalender: Tag 1 ist Montag, 4. Januar 2027
const START = new Date(2027, 0, 4, 12);
export function dateOf(day) {
  const d = new Date(START);
  d.setDate(d.getDate() + day - 1);
  return d;
}
const pad = (n) => String(n).padStart(2, "0");
export const fmtDate = (day) => {
  const d = dateOf(day);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};
export const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export const WD_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const weekday = (day) => dateOf(day).getDay();
export const isWeekend = (day) => [0, 6].includes(weekday(day));
export const fmtDay = (day) => `${WD[weekday(day)]}, ${fmtDate(day)}`;
export const fmtLong = (day) => {
  const d = dateOf(day);
  return `${WD_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export function nextWeekday(day) {
  let d = day;
  while (isWeekend(d)) d++;
  return d;
}
export function lastDayOfMonth(day) {
  let d = day;
  const m = dateOf(day).getMonth();
  while (dateOf(d + 1).getMonth() === m) d++;
  return d;
}

// IBAN (DE): Prüfsumme nach ISO 13616 / Mod 97
function mod97(digits) {
  let r = 0;
  for (let i = 0; i < digits.length; i += 7) r = Number(String(r) + digits.slice(i, i + 7)) % 97;
  return r;
}
export function makeIBAN(blz, konto) {
  const bban = blz + String(konto).padStart(10, "0");
  const check = 98 - mod97(bban + "131400");
  return "DE" + String(check).padStart(2, "0") + bban;
}
export const cleanIBAN = (s) => String(s || "").replace(/\s+/g, "").toUpperCase();
export function validIBAN(s) {
  const v = cleanIBAN(s);
  if (!/^DE\d{20}$/.test(v)) return false;
  return mod97(v.slice(4) + "1314" + v.slice(2, 4)) === 1;
}
export const fmtIBAN = (s) => cleanIBAN(s).replace(/(.{4})/g, "$1 ").trim();

// Steuer-ID: 11 Ziffern, Prüfziffer nach ISO 7064 Mod 11,10
function steuerCheck(first10) {
  let product = 10;
  for (const ch of first10) {
    let sum = (Number(ch) + product) % 10;
    if (sum === 0) sum = 10;
    product = (sum * 2) % 11;
  }
  const c = 11 - product;
  return c === 10 ? 0 : c;
}
export function makeSteuerId() {
  let s = String(rint(1, 9));
  for (let i = 0; i < 9; i++) s += rint(0, 9);
  return s + steuerCheck(s);
}
export function validSteuerId(s) {
  const v = String(s || "").replace(/\s+/g, "");
  if (!/^[1-9]\d{10}$/.test(v)) return false;
  return steuerCheck(v.slice(0, 10)) === Number(v[10]);
}
export const fmtSteuerId = (s) => {
  const v = String(s);
  return `${v.slice(0, 2)} ${v.slice(2, 5)} ${v.slice(5, 8)} ${v.slice(8)}`;
};

export function makeAusweisNr() {
  const al = "CFGHJKLMNPRTVWXYZ0123456789";
  let s = pick("LMNPRT".split(""));
  for (let i = 0; i < 8; i++) s += al[rint(0, al.length - 1)];
  return s;
}

export const norm = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/str\.(\s|$)/g, "straße$1")
    .replace(/strasse/g, "straße");

export const num = (s) => {
  if (typeof s === "number") return s;
  let t = String(s ?? "").trim().replace(/[€\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (!/^-?\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(/[^\d.\-]/g, "");
  if (t === "" || t === "-") return NaN;
  return Number(t);
};
