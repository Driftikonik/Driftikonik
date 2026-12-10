// =====================================================================
//  Live-Admin: Spielzustand für die zehn Live-Werkzeuge
//  Offline wirken alle Werkzeuge auf die lokalen KI-Mitspieler und dich,
//  online zusätzlich über Supabase auf alle verbundenen Spieler.
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx, addNews, addMail, log, person, fullName, spawnCrisis } from "../engine.js";
import { uid, round2 } from "../util.js";
import { adminLog, adminWarn } from "./adminApi.js";

export function ensureServer(g) {
  if (!g.server) g.server = { news: null, maintenance: null, frozen: {}, kicked: {}, banned: {}, warnCount: {} };
  return g.server;
}
// Wirkung eines Admin-Ereignisses auf diesen Spielstand (auch für Online-Ereignisse an „mich“)
export function applyAdminEvent(g, ev, self = "p") {
  const S = ensureServer(g);
  const P = ev.payload || {};
  const target = ev.target || "all";
  const mine = target === "all" || target === self || target === "p";
  switch (ev.type) {
    case "news":
      S.news = { text: String(P.text || "").slice(0, 160), at: Date.now() };
      addNews(g, `EILMELDUNG: ${S.news.text}`, "tagesblatt", "bad");
      break;
    case "reward": {
      const list = target === "all" ? [g.player, ...g.bots] : [person(g, target === self ? "p" : target)].filter(Boolean);
      for (const x of list) {
        fx(x, { geld: +P.money || 0, followers: +P.followers || 0 }, null, g);
        if (x.isPlayer && P.material) x.flags.baumaterial = round2((x.flags.baumaterial || 0) + +P.material);
      }
      if (mine) addMail(g, { from: "Kesselbach-Server", subject: "Konjunkturpaket erhalten", body: `Das Admin-Team schickt dir: ${P.money ? `${P.money} € ` : ""}${P.followers ? `${P.followers} Follower ` : ""}${P.material ? `Baumaterial im Wert von ${P.material} €` : ""}`.trim() });
      break;
    }
    case "warn": {
      const id = target === self ? "p" : target;
      S.warnCount[id] = (S.warnCount[id] || 0) + 1;
      adminWarn(g, id, P.reason || "Verwarnung durch die Admin-Polizei", P.stress ?? 10, P.ansehen ?? 3);
      break;
    }
    case "freeze":
      S.frozen[target === self ? "p" : target] = true;
      break;
    case "unfreeze":
      delete S.frozen[target === self ? "p" : target];
      break;
    case "kick":
      S.kicked[target === self ? "p" : target] = g.day;
      break;
    case "ban":
      S.banned[target === self ? "p" : target] = P.reason || "Regelverstoß";
      break;
    case "weather":
      g.weather = { type: P.type || "klar", day: g.day, admin: true, until: g.day + (P.days ?? 1) };
      break;
    case "event":
      if (P.type === "aus") g.cityEvent = null;
      else {
        g.cityEvent = { type: P.type, until: g.day + (P.days ?? 2), admin: true };
        if (P.type === "krise" && !g.crises.length) spawnCrisis(g, "bank");
        addNews(g, P.type === "stadtfest" ? "Stadtfest in Kesselbach eröffnet!" : P.type === "stromausfall" ? "Großer Stromausfall in Kesselbach" : P.type === "demo" ? "Großdemonstration vor dem Rathaus" : "Wirtschaftskrise erfasst Kesselbach", "tagesblatt", P.type === "stadtfest" ? "good" : "bad");
      }
      break;
    case "maintenance":
      S.maintenance = P.off ? null : { at: P.at || Date.now() + (P.minutes || 5) * 60000, msg: P.msg || "Wartungsarbeiten am Server" };
      break;
    case "klipp_delete": {
      const c = g.social?.clips?.find((x) => String(x.id) === String(P.id));
      if (c) {
        c.flag = "removed";
        c.total = c.views;
      }
      break;
    }
    case "trend":
      g.adminTrends = [...(g.adminTrends || []).filter((t) => t.until >= g.day), { tag: P.tag || null, topic: P.topic || null, until: g.day + (P.days ?? 2) }].slice(-4);
      break;
    default:
      break;
  }
  if (ev.byAdmin) adminLog(g, `Live: ${ev.type}${target !== "all" ? ` → ${target === "p" ? "dich" : fullName(person(g, target)) || target}` : " → alle"}`);
}

// Anti-Cheat (offline): Sprünge bei Geld und Followern erkennen
export function acSnapshot(g) {
  const now = Date.now();
  const snap = (g.acSnap ||= {});
  const flags = (g.acFlags ||= []);
  for (const x of [g.player, ...g.bots]) {
    const s = snap[x.id];
    if (s) {
      const dt = Math.max(1, (now - s.t) / 1000);
      const dm = x.money - s.money;
      const df = x.followers - s.followers;
      if (dt < 900 && (dm > 100000 || (s.money > 1000 && x.money > s.money * 8 && dm > 20000))) flags.unshift({ id: uid(), who: x.id, kind: "geld", delta: Math.round(dm), secs: Math.round(dt), t: now });
      if (dt < 900 && df > 20000) flags.unshift({ id: uid(), who: x.id, kind: "follower", delta: Math.round(df), secs: Math.round(dt), t: now });
    }
    snap[x.id] = { money: x.money, followers: x.followers, t: now };
  }
  if (flags.length > 30) flags.length = 30;
}
export const isSuspicious = (g, id) => (g.acFlags || []).some((f) => f.who === id && Date.now() - f.t < 600000);

// Beispiel-Tickets der KI-Mitspieler (nur offline, damit der Support-Chat nicht leer ist)
export const BOT_TICKETS = [
  { subject: "Antrag hängt seit Tagen", body: "Mein Bürgergeld-Antrag steht seit einer Woche auf „in Prüfung“. Kann das jemand anschauen?" },
  { subject: "Laptop-Passwort vergessen", body: "Wie war nochmal das Passwort für den Laptop? Ich komme nicht mehr rein." },
  { subject: "Auto steckt fest", body: "Mein Auto steht in einer Hecke am Park und fährt nicht mehr raus." },
];
