// =====================================================================
//  Klipp · Kurzvideo-Plattform im Spiel (fiktiv)
//  Clips drehen, Algorithmus, Trends, Ausrüstung, Creator-Programm,
//  Kooperationen mit Werbekennzeichnung, Live-Geschenke, Auszahlung,
//  Steuer und Meldung beim Jobcenter.
//  Spieleentwickler: Niyadim
// =====================================================================
import { rnd, rint, chance, pick, round2, uid, clamp, dateOf, fmtEUR, weekday } from "./util.js";
import { fx, log, addMail, addNews, issueBill } from "./engine.js";

export const TOPICS = {
  alltag: { name: "Mein Alltag", icon: "home", base: 1.0, desc: "Ehrlich, nahbar, wenig Risiko." },
  behoerde: { name: "Behörden-Wahnsinn", icon: "file", base: 1.15, desc: "Anträge, Wartenummern, Bescheide. Viele kennen das." },
  kochen: { name: "Günstig kochen", icon: "utensils", base: 1.05, desc: "Gericht für unter 2 €. Wird oft gespeichert." },
  fitness: { name: "Fitness", icon: "activity", base: 1.0, desc: "Workout im Park. Hält dich auch selbst fit." },
  comedy: { name: "Comedy-Sketch", icon: "smile", base: 1.2, desc: "Hohe Reichweite, wenn es zündet. Braucht Erfahrung." },
  finanzen: { name: "Spartipps", icon: "wallet", base: 1.05, desc: "Geld, Konto, Sparen. Werbepartner mögen das." },
  vlog: { name: "Stadt-Vlog", icon: "globe", base: 1.0, desc: "Zeig Kesselbach. Drehorte wie Bundestag oder See bringen mehr." },
  politik: { name: "Politik-Kommentar", icon: "megaphone", base: 1.1, desc: "Polarisiert: viele Aufrufe, aber Shitstorm-Gefahr." },
  tanz: { name: "Tanz-Trend", icon: "music", base: 0.9, desc: "Nur stark, wenn der Sound gerade im Trend ist." },
};
export const HOOKS = {
  frage: { name: "Frage an die Zuschauer", mult: 1.05, risk: 0 },
  fakt: { name: "Krasser Fakt", mult: 1.2, risk: 0.04 },
  vorher: { name: "Vorher / Nachher", mult: 1.1, risk: 0 },
  pov: { name: "POV-Szene", mult: 1.12, risk: 0 },
  clickbait: { name: "Clickbait-Titel", mult: 1.3, risk: 0.12 },
};
export const LENGTHS = {
  15: { name: "15 Sekunden", energie: 8, hours: 1, mult: 1.15, conv: 0.8 },
  30: { name: "30 Sekunden", energie: 12, hours: 1.5, mult: 1.0, conv: 1.0 },
  60: { name: "über 1 Minute", energie: 18, hours: 2.5, mult: 0.85, conv: 1.35 },
};
export const GEAR = {
  licht: { name: "Ringlicht", price: 39, q: 0.07, desc: "Gleichmäßiges Licht im Gesicht." },
  mic: { name: "Ansteckmikrofon", price: 59, q: 0.08, desc: "Klarer Ton – Zuschauer bleiben länger." },
  gimbal: { name: "Smartphone-Gimbal", price: 89, q: 0.06, desc: "Ruhige Aufnahmen beim Laufen (Vlogs)." },
  schnitt: { name: "Schnitt-App Pro", price: 9.99, monthly: true, q: 0.07, desc: "Untertitel, Effekte. 9,99 € im Monat." },
  kamera: { name: "Gebrauchte Systemkamera", price: 549, q: 0.14, desc: "Kinoreife Bilder. Deutlich mehr Qualität." },
  studio: { name: "Licht- und Tonstudio", price: 1290, q: 0.12, desc: "Profi-Set für den Heimdreh." },
};
const BRANDS = [
  { brand: "Kessel-Quelle Limo", cat: "getraenk", fit: ["alltag", "kochen", "tanz", "comedy"] },
  { brand: "SparFuchs Girokonto", cat: "finanzen", fit: ["finanzen", "alltag"] },
  { brand: "FitBox Proteinriegel", cat: "fitness", fit: ["fitness"] },
  { brand: "Kochkiste Kesselbach", cat: "kochen", fit: ["kochen"] },
  { brand: "SchildVPN", cat: "tech", fit: ["comedy", "politik", "vlog"] },
  { brand: "Glücksrad24 Casino", cat: "gluecksspiel", fit: ["comedy", "tanz"], shady: true },
  { brand: "Möbel Brandt", cat: "wohnen", fit: ["alltag", "vlog"] },
];
const SOUNDS = ["„Kesselbach Nights“", "„Bürgergeld Blues“ (Remix)", "„Montagmorgen“", "„Tanz mit der Akte“", "„Sommer am Kesselsee“", "„Rathaus-Rap“"];

const PROGRAM = { followers: 10000, views30: 100000 };
const RPM = [0.4, 0.95]; // Euro pro 1.000 qualifizierte Aufrufe (Clips über 1 Minute)
const GRUNDFREIBETRAG = 12096;

export function ensureSocial(g) {
  if (!g.social) {
    const p = g.player;
    const handle = "@" + (p.vorname + "." + p.nachname).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9.]/g, "");
    g.social = { handle, clips: [], gear: {}, skill: 0, program: false, gewerbe: false, balance: 0, earnedMonth: 0, earnedYear: 0, earnedTotal: 0, offers: [], deal: null, lastLive: -9, todayClips: 0, todayDay: g.day, hist: [{ d: g.day, f: Math.round(p.followers) }], strikes: 0, bannedUntil: 0, milestones: [], likes: 0, fa: false, gewerbeWarn: 0 };
  }
  return g.social;
}

// Trends des Tages (für alle gleich, wechseln täglich)
export function trends(g) {
  const keys = Object.keys(TOPICS);
  const s = (g.day * 9301 + 49297) % 233280;
  const a = keys[s % keys.length];
  const b = keys[(s * 7 + 3) % keys.length];
  const sound = SOUNDS[g.day % SOUNDS.length];
  // Admin-Trendsteuerung: gepushte Hashtags/Themen haben Vorrang
  const adm = (g.adminTrends || []).filter((t) => (t.until ?? 0) >= g.day);
  const topics = a === b ? [a] : [a, b];
  for (const t of adm) if (t.topic && TOPICS[t.topic] && !topics.includes(t.topic)) topics.unshift(t.topic);
  return { topics, sound, hashtag: adm.find((t) => t.tag)?.tag || ["#kesselbach", "#ehrlich", "#sparen", "#behördenalltag", "#fyp", "#politik"][g.day % 6], pushed: adm.map((t) => t.tag || t.topic) };
}

export function quality(g) {
  const S = ensureSocial(g);
  let q = 0.28 + (S.skill / 100) * 0.3;
  for (const [k, v] of Object.entries(GEAR)) if (S.gear[k]) q += v.q;
  return clamp(q, 0, 1);
}

function fit(g, topic, loc) {
  const p = g.player;
  let f = TOPICS[topic].base;
  if (topic === "behoerde") f *= p.rank <= 3 ? (p.bg.status !== "none" ? 1.25 : 1.1) : 0.8;
  if (topic === "politik") f *= p.rank >= 4 ? 1.3 : 0.9;
  if (topic === "fitness") f *= p.health > 60 ? 1.1 : 0.8;
  if (topic === "comedy") f *= 0.6 + (ensureSocial(g).skill / 100) * 0.9;
  if (topic === "kochen" && p.vorrat > 0) f *= 1.05;
  if (topic === "vlog") f *= loc === "bundestag" || loc === "park" || loc === "praesidialamt" ? 1.35 : loc ? 1.1 : 0.95;
  if (trends(g).topics.includes(topic)) f *= topic === "tanz" ? 2.3 : 1.45;
  return f;
}
// Anteil der Follower, die einen neuen Clip angezeigt bekommen (ca. 7 % → 1,5 %)
function reach(f) {
  return clamp(0.08 * Math.pow(1000 / (f + 1000), 0.25), 0.015, 0.08);
}
function hourMult(h) {
  if (h >= 18 && h < 22) return 1.25;
  if (h >= 12 && h < 14) return 1.1;
  if (h >= 0 && h < 6) return 0.6;
  if (h >= 22) return 0.9;
  return 1;
}

// grobe Vorhersage für die Oberfläche
export function forecast(g, { topic, hook, len, loc, hour }) {
  const p = g.player;
  const q = quality(g);
  const score = q * fit(g, topic, loc) * HOOKS[hook].mult * LENGTHS[len].mult * hourMult(hour ?? 12);
  const seed = 250 + p.followers * reach(p.followers);
  return { q, low: Math.round(seed * (1 + score * 2)), high: Math.round(seed * (1 + score * 9)) };
}

export function canPost(g, { len }) {
  const S = ensureSocial(g);
  const p = g.player;
  if ((p.alter ?? 30) < 13) return "Klipp ist erst ab 13 Jahren erlaubt (Nutzungsbedingungen)";
  if (S.bannedUntil > g.day) return `Konto gesperrt bis Tag ${S.bannedUntil} (Community-Richtlinien)`;
  if (p.blockedUntil > g.day) return p.blockReason || "Gerade nicht möglich";
  if (p.energie < LENGTHS[len].energie) return "Zu wenig Energie";
  if (S.todayDay === g.day && S.todayClips >= 4) return "Heute schon 4 Clips – der Algorithmus drosselt Spam";
  return true;
}

const COMMENTS = {
  good: ["Endlich sagt es mal jemand 🙌", "Wie hast du das geschnitten?", "Mehr davon!", "Ich fühl das so sehr", "Teil 2 bitte!!", "Bester Clip heute", "Gespeichert 🔖"],
  neutral: ["Okay 😅", "Hmm", "Ton war etwas leise", "Wo ist das in Kesselbach?", "Erster!", "Algorithmus hat mich hergebracht"],
  bad: ["Was soll das?", "Unfollow.", "Peinlich", "Fake News", "Clickbait…", "Das ist doch gestellt"],
};

export function postClip(g, { topic, hook, len, loc = null, hour = 12, sponsored = false, label = true }) {
  const S = ensureSocial(g);
  const p = g.player;
  const ok = canPost(g, { len });
  if (ok !== true) return { error: ok };
  if (S.todayDay !== g.day) {
    S.todayDay = g.day;
    S.todayClips = 0;
  }
  S.todayClips++;
  const L = LENGTHS[len];
  const out = [];
  fx(p, { energie: -L.energie, stress: 2 }, out, g);
  if (topic === "fitness") fx(p, { gesundheit: 1.5 }, out, g);
  const q = quality(g);
  const f = fit(g, topic, loc);
  const spam = S.todayClips > 2 ? 0.75 : 1;
  const score = q * f * HOOKS[hook].mult * L.mult * hourMult(hour) * spam * (sponsored ? 0.85 : 1) * Math.exp(rnd(-0.9, 0.9));
  // Nur ein Teil der Follower sieht einen Clip; große Accounts erreichen anteilig weniger
  const seed = 250 + p.followers * reach(p.followers) * rnd(0.8, 1.2);
  let views = seed * (1 + score * 5);
  let viral = false;
  if (chance(0.01 + 0.04 * q * Math.min(1.5, f))) {
    viral = true;
    views *= rnd(10, 60);
  }
  views = Math.round(Math.min(views, 150000 + 3000000 * q));
  // Shitstorm / Richtlinien
  let flag = null;
  const risk = HOOKS[hook].risk + (topic === "politik" ? 0.06 + (hook === "clickbait" ? 0.08 : 0) : 0);
  if (chance(risk)) flag = topic === "politik" && chance(0.5) ? "shitstorm" : "removed";
  const clip = {
    id: uid(), day: g.day, topic, hook, len, loc, hour, q: round2(q), viral, sponsored, label, flag,
    total: flag === "removed" ? Math.round(views * 0.05) : views,
    views: 0, likes: 0, comments: 0, shares: 0, gained: 0, earned: 0, age: 0, comm: [],
  };
  // erste Stunden
  tickClip(g, clip, 0.45);
  S.clips.unshift(clip);
  if (S.clips.length > 60) S.clips.length = 60;
  S.skill = clamp(S.skill + Math.max(0.6, 4 - S.skill / 30));
  // Folgen
  let msg = `Dein Clip ist online: ${fmtNumS(clip.views)} Aufrufe in den ersten Stunden.`;
  let tone = "good";
  if (flag === "removed") {
    S.strikes++;
    msg = `Klipp hat deinen Clip entfernt (Verstoß gegen die Community-Richtlinien). Verwarnung ${S.strikes}/3.`;
    tone = "bad";
    if (S.strikes >= 3) {
      S.bannedUntil = g.day + 30;
      S.strikes = 0;
      msg += " Dein Konto ist 30 Tage gesperrt.";
    }
  } else if (flag === "shitstorm") {
    fx(p, { beliebtheit: -4, ansehen: -3, stress: 10 }, out, g);
    msg = `Shitstorm! Dein Kommentar wird zerrissen – aber alle schauen hin (${fmtNumS(clip.views)} Aufrufe).`;
    tone = "bad";
    if (p.rank >= 4) addNews(g, `Netz-Empörung über Video von ${p.vorname} ${p.nachname}`, "klipp", "bad", "p");
  }
  if (sponsored && S.deal) {
    const d = S.deal;
    p.money = round2(p.money + d.pay);
    S.earnedYear = round2(S.earnedYear + d.pay);
    S.earnedTotal = round2(S.earnedTotal + d.pay);
    incomeForJobcenter(g, d.pay);
    msg += ` Kooperation mit ${d.brand}: ${fmtEUR(d.pay)} überwiesen.`;
    if (!label && chance(0.35)) {
      const fine = rint(500, 1800);
      issueBill(g, p, { from: "Wettbewerbszentrale", title: "Abmahnung: Schleichwerbung ohne Kennzeichnung", amount: fine, dueIn: 14 });
      addMail(g, { from: "Wettbewerbszentrale", subject: "Abmahnung wegen fehlender Werbekennzeichnung", important: true, body: `Ihr Clip mit ${d.brand} war nicht als Werbung gekennzeichnet (§ 5a UWG). Wir fordern ${fmtEUR(fine)} und eine Unterlassungserklärung.` });
      msg += " Achtung: Schleichwerbung wurde abgemahnt.";
      tone = "bad";
    }
    if (d.shady && p.rank >= 2) {
      fx(p, { ansehen: -6 }, out, g);
      addNews(g, `Glücksspiel-Werbung: ${p.vorname} ${p.nachname} in der Kritik`, "tagesblatt", "bad", "p");
    }
    S.deal = null;
  }
  log(g, "leben", `Klipp: ${TOPICS[topic].name} gepostet (${fmtNumS(clip.views)} Aufrufe).`, tone);
  return { msg, tone, deltas: out, title: "Klipp", clip };
}

function fmtNumS(n) {
  return n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " Mio." : n >= 1e4 ? Math.round(n / 1000) + " Tsd." : String(Math.round(n));
}
export { fmtNumS };

// Anteil der Gesamtaufrufe dazurechnen (Tag 0: 45 %, dann abklingend)
function tickClip(g, c, share) {
  const S = g.social;
  const p = g.player;
  const v = Math.round(c.total * share);
  if (v <= 0) return;
  const likeRate = (0.035 + c.q * 0.06) * (c.flag === "shitstorm" ? 0.5 : 1);
  const likes = Math.round(v * likeRate);
  const comments = Math.round(likes * rnd(0.02, 0.05) * (c.flag === "shitstorm" ? 4 : 1));
  const shares = Math.round(v * (c.viral ? 0.008 : 0.003));
  // Umwandlung Zuschauer → Follower, mit Sättigung bei großen Accounts
  const conv = (0.002 + c.q * 0.006) * LENGTHS[c.len].conv * (c.flag === "shitstorm" ? 0.3 : 1) / (1 + p.followers / 300000);
  const gained = Math.round(v * conv) - (c.flag === "shitstorm" ? Math.round(p.followers * 0.01) : 0);
  c.views += v;
  c.likes += likes;
  c.comments += comments;
  c.shares += shares;
  c.gained += gained;
  S.likes += likes;
  p.followers = Math.max(0, Math.round(p.followers + gained));
  // Creator-Programm: nur Clips über einer Minute, ca. 60 % qualifizierte Aufrufe
  if (S.program && c.len === 60 && c.flag !== "removed") {
    const e = round2(((v * 0.6) / 1000) * rnd(RPM[0], RPM[1]) * (0.7 + c.q * 0.6));
    c.earned = round2(c.earned + e);
    S.balance = round2(S.balance + e);
  }
  if (c.comm.length < 3 && comments > 0) {
    const mood = c.flag ? "bad" : c.q > 0.55 || c.viral ? "good" : "neutral";
    c.comm.push(pick(COMMENTS[mood]));
    if (chance(0.4)) c.comm.push(pick(COMMENTS[chance(0.7) ? mood : "neutral"]));
  }
}

export function views30(g) {
  const S = ensureSocial(g);
  return S.clips.filter((c) => g.day - c.day <= 30).reduce((s, c) => s + c.views, 0);
}
export function programStatus(g) {
  const p = g.player;
  return [
    { label: `${PROGRAM.followers.toLocaleString("de-DE")} Follower`, ok: p.followers >= PROGRAM.followers, have: Math.round(p.followers) },
    { label: `${PROGRAM.views30.toLocaleString("de-DE")} Aufrufe in 30 Tagen`, ok: views30(g) >= PROGRAM.views30, have: views30(g) },
    { label: "Mindestens 18 Jahre alt", ok: p.alter >= 18, have: p.alter },
  ];
}
export function joinProgram(g) {
  const S = ensureSocial(g);
  if (!programStatus(g).every((x) => x.ok)) return { error: "Voraussetzungen fürs Creator-Programm noch nicht erfüllt" };
  S.program = true;
  return { msg: "Willkommen im Klipp Creator-Programm! Clips über einer Minute bringen jetzt Geld.", tone: "good", title: "Klipp" };
}

export function buyGear(g, id) {
  const S = ensureSocial(g);
  const p = g.player;
  const it = GEAR[id];
  if (!it || S.gear[id]) return { error: "Schon vorhanden" };
  if (p.money - it.price < -200) return { error: "Nicht genug Geld" };
  p.money = round2(p.money - it.price);
  S.gear[id] = g.day;
  return { msg: `${it.name} gekauft.`, tone: "good", title: "Klipp-Ausrüstung", deltas: [["geld", -it.price]] };
}

export function goLive(g) {
  const S = ensureSocial(g);
  const p = g.player;
  if ((p.alter ?? 30) < 16) return { error: "Live-Streams ab 16 Jahren" };
  if (p.followers < 1000) return { error: "Live-Streams ab 1.000 Followern" };
  if (S.lastLive === g.day) return { error: "Heute warst du schon live" };
  if (p.energie < 15) return { error: "Zu wenig Energie" };
  S.lastLive = g.day;
  const out = [];
  fx(p, { energie: -15, stress: 4 }, out, g);
  const q = quality(g);
  const viewers = Math.round(p.followers * rnd(0.002, 0.01) * (0.6 + q));
  const gifts = round2(viewers * rnd(0.02, 0.09) * (0.6 + q) * 0.5); // Plattform behält ca. 50 %
  const gained = Math.round(viewers * rnd(0.02, 0.06));
  p.followers = Math.round(p.followers + gained);
  S.balance = round2(S.balance + gifts);
  return { msg: `Live: ${viewers} Zuschauer, ${fmtEUR(gifts, true)} an Geschenken (nach Abzug des Plattformanteils), +${gained} Follower.`, tone: "good", title: "Klipp Live", deltas: out };
}

export function acceptOffer(g, id) {
  const S = ensureSocial(g);
  const o = S.offers.find((x) => x.id === id);
  if (!o) return { error: "Angebot nicht mehr verfügbar" };
  if ((g.player.alter ?? 30) < 16) return { error: "Werbeverträge unter 16 nur über die Eltern – sie haben abgelehnt." };
  if (S.deal) return { error: "Erst die laufende Kooperation erfüllen" };
  S.deal = o;
  S.offers = S.offers.filter((x) => x.id !== id);
  return { msg: `Kooperation mit ${o.brand} angenommen. Dreh einen Werbeclip (am besten: ${o.fit.map((t) => TOPICS[t].name).join(" oder ")}).`, tone: "good", title: "Klipp" };
}
export function declineOffer(g, id) {
  const S = ensureSocial(g);
  S.offers = S.offers.filter((x) => x.id !== id);
  return { msg: "Angebot abgelehnt.", tone: "neutral", title: "Klipp" };
}
export function registerGewerbe(g) {
  const S = ensureSocial(g);
  const p = g.player;
  if (S.gewerbe) return { error: "Gewerbe ist schon angemeldet" };
  if ((p.alter ?? 30) < 18) return { error: "Ein Gewerbe anmelden kannst du erst ab 18 (vorher nur mit Genehmigung des Familiengerichts)." };
  p.money = round2(p.money - 26);
  S.gewerbe = true;
  addMail(g, { from: "Stadt Kesselbach · Gewerbeamt", subject: "Gewerbeanmeldung bestätigt", body: `Ihr Gewerbe „Content Creation / Influencer-Marketing“ ist angemeldet. Gebühr: 26,00 €. Das Finanzamt erhält automatisch eine Mitteilung.` });
  return { msg: "Gewerbe angemeldet (26 €). Du bist jetzt offiziell Content Creator.", tone: "good", title: "Gewerbeamt", deltas: [["geld", -26]] };
}

// Einnahmen müssen beim Jobcenter gemeldet werden (Anrechnung auf das Bürgergeld)
function incomeForJobcenter(g, amount) {
  const p = g.player;
  if (p.bg.status !== "bewilligt" || amount <= 0) return;
  p.minijobMonat = round2((p.minijobMonat || 0) + amount);
  if (!p.bg.needsVM && !p.bg.meldeEinkommen) {
    p.bg.needsVM = true;
    p.bg.vmSince = g.day;
    p.bg.meldeEinkommen = false;
  }
}

// Täglicher Ablauf (aus endDay aufgerufen)
export function socialDay(g) {
  const S = ensureSocial(g);
  const p = g.player;
  for (const c of S.clips) {
    if (c.age >= (c.viral ? 7 : 4)) continue;
    c.age++;
    const share = c.viral ? [0, 0.25, 0.14, 0.07, 0.04, 0.025, 0.02, 0.015][c.age] || 0 : [0, 0.32, 0.15, 0.08][c.age] || 0;
    tickClip(g, c, share);
    if (c.viral && c.age === 1 && c.flag !== "removed") {
      addNews(g, `Kesselbacher Clip geht viral: ${S.handle} mit „${TOPICS[c.topic].name}“`, "klipp", "good", "p");
      fx(p, { beliebtheit: p.rank >= 2 ? 3 : 1.5, ansehen: 1 }, null, g);
    }
  }
  // ohne neue Clips verliert man langsam Reichweite
  const last = S.clips[0];
  if (p.followers > 500) p.followers = Math.round(p.followers * (!last || g.day - last.day > 7 ? 0.996 : 0.9995));
  S.hist.push({ d: g.day, f: Math.round(p.followers) });
  if (S.hist.length > 90) S.hist.shift();
  // Meilensteine
  for (const m of [1000, 10000, 100000, 1000000]) {
    if (p.followers >= m && !S.milestones.includes(m)) {
      S.milestones.push(m);
      addMail(g, { from: "Klipp Creator-Team", subject: `${m.toLocaleString("de-DE")} Follower!`, body: `Glückwunsch ${S.handle}! Du hast ${m.toLocaleString("de-DE")} Follower erreicht.${m === 1000 ? " Ab jetzt kannst du live gehen und Geschenke erhalten." : m === 10000 ? " Du kannst dich jetzt fürs Creator-Programm bewerben (Clips über 1 Minute werden bezahlt)." : ""}` });
    }
  }
  // Kooperationsanfragen
  S.offers = S.offers.filter((o) => o.until >= g.day);
  if (p.followers >= 5000 && (p.alter ?? 30) >= 16 && S.offers.length < 3 && chance(Math.min(0.35, p.followers / 120000 + 0.06))) {
    const b = pick(BRANDS);
    const pay = Math.round(p.followers * rnd(0.01, 0.03) * (0.8 + quality(g) * 0.5));
    S.offers.push({ id: uid(), brand: b.brand, cat: b.cat, fit: b.fit, shady: !!b.shady, pay, until: g.day + 5 });
  }
  // Auszahlung am Monatsanfang (ab 10 €)
  if (dateOf(g.day).getDate() === 1 && S.balance >= 10) {
    const amt = S.balance;
    S.balance = 0;
    p.money = round2(p.money + amt);
    S.earnedMonth = amt;
    S.earnedYear = round2(S.earnedYear + amt);
    S.earnedTotal = round2(S.earnedTotal + amt);
    incomeForJobcenter(g, amt);
    addMail(g, { from: "Klipp Payments", subject: `Auszahlung ${fmtEUR(amt, true)}`, body: `Deine Einnahmen aus Creator-Programm und Live-Geschenken (${fmtEUR(amt, true)}) wurden auf dein Konto überwiesen.${p.bg.status === "bewilligt" ? "\n\nHinweis: Einnahmen musst du dem Jobcenter melden (Veränderungsmitteilung)." : ""}` });
  }
  // Finanzamt: steuerliche Erfassung und Gewerbe
  if (S.earnedTotal >= 1000 && !S.fa) {
    S.fa = true;
    addMail(g, { from: "Finanzamt Kesselbach", subject: "Fragebogen zur steuerlichen Erfassung", important: true, body: "Uns liegen Hinweise auf regelmäßige Einnahmen aus Social Media vor. Bitte melden Sie ein Gewerbe an und reichen Sie den Fragebogen zur steuerlichen Erfassung ein. Einnahmen über dem Grundfreibetrag sind einkommensteuerpflichtig." });
  }
  if (S.fa && !S.gewerbe && (p.alter ?? 30) >= 18 && g.day - (S.gewerbeWarn || 0) > 30) {
    if (S.gewerbeWarn) {
      issueBill(g, p, { from: "Stadt Kesselbach · Ordnungsamt", title: "Bußgeld: fehlende Gewerbeanmeldung", amount: 150, dueIn: 14 });
    }
    S.gewerbeWarn = g.day;
  }
  // Jahresende: Einkommensteuer auf Social-Media-Gewinne
  const d = dateOf(g.day);
  if (d.getMonth() === 0 && d.getDate() === 1 && S.earnedYear > 0) {
    if (S.earnedYear > GRUNDFREIBETRAG) {
      const tax = round2((S.earnedYear - GRUNDFREIBETRAG) * 0.25);
      issueBill(g, p, { from: "Finanzamt Kesselbach", title: `Einkommensteuer Social Media (${d.getFullYear() - 1})`, amount: tax, dueIn: 30 });
    }
    S.earnedYear = 0;
  }
}

// Einnahmen-Hinweis für die Oberfläche
export function taxHint(g) {
  const S = ensureSocial(g);
  const over = Math.max(0, S.earnedYear - GRUNDFREIBETRAG);
  return { year: S.earnedYear, reserve: round2(over * 0.25), free: GRUNDFREIBETRAG };
}
export { PROGRAM, RPM };
export const isWeekendDay = (g) => [0, 6].includes(weekday(g.day));
