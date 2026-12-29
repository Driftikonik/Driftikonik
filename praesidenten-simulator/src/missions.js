// =====================================================================
//  Missionen · Story-Kapitel je Rang und Tagesziele
//  Jedes Ziel kennt seinen Ort in der 3D-Stadt (target = Gebäude,
//  point = Interaktionspunkt drinnen) und die passende Handy-App.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { reqStatus, openBills, crisisDecider, dispo, electionFor, tierForRank, TIER_LABEL } from "./engine.js";
import { fmtDay, fmtDate, fmtEUR, weekday, isWeekend, plural} from "./util.js";
import { lifeStatus, eduN } from "./life.js";
import { currentJob, isWorkday, jobZeit, fmtHour, jobLabel, promoStatus } from "./jobs.js";
import { PLACE } from "./places.js";
import { storySteps } from "./story.js";

export const CHAPTERS = [
  { title: "Ganz unten", intro: "Kesselbach, Januar 2027. Kein Job, kaum Geld, ein Bett in der Notunterkunft. Erst einmal musst du über die Runden kommen." },
  { title: "Der erste Job", intro: "Drei Schichten pro Woche im Getränkemarkt. Wenig Geld, aber ein Anfang. Jetzt brauchst du mehr Bildung und eine Chance." },
  { title: "Im Rathaus", intro: "Praktikum bei der Stadt. Kaffee holen, Akten tragen, Leute kennenlernen. Wer hier auffällt, kommt weiter." },
  { title: "Hinter dem Schalter", intro: "Jetzt sitzt du selbst im Jobcenter und entscheidest über Anträge. Zeit, politisch aktiv zu werden." },
  { title: "Stadtrat", intro: "Ein Sitz im Rat der Stadt. Abstimmungen, Anträge, Sprechstunden. Das Rathaus ist das nächste Ziel." },
  { title: "Stadtoberhaupt", intro: "Du führst die Stadtverwaltung. Die Bundespolitik schaut schon auf dich." },
  { title: "Berlin ruft", intro: "Mitglied des Bundestags. Reden, Ausschüsse, Abstimmungen. Ein Ministerium wäre der nächste Schritt." },
  { title: "Am Kabinettstisch", intro: "Ein eigenes Ministerium. Jetzt geht es um die Regierungsspitze." },
  { title: "Kanzleramt", intro: "Du führst die Regierung. Nur ein Amt steht noch höher." },
  { title: "Staatsoberhaupt", intro: "Präsidentin oder Präsident der Republik. Halte das Land zusammen und werde wiedergewählt." },
];

// Arbeitsplatz je Rang (dort sammelt man Erfahrung)
export const WORKPLACE = { 0: "jobcenter", 1: "getraenke", 2: "rathaus", 3: "jobcenter", 4: "rathaus", 5: "rathaus", 6: "bundestag", 7: "ministerien", 8: "bundestag", 9: "praesidialamt" };
const WORK_POINT = { 1: "kasse", 2: "praktikum", 3: "schreibtisch", 4: "rat", 5: "buero", 6: "pult", 7: "kabinett", 8: "pult", 9: "amtszimmer" };

function reqStep(g, r, rank) {
  const w = { target: WORKPLACE[rank], point: WORK_POINT[rank], tab: "amt" };
  const map = {
    alter: { text: `Mindestalter ${r.need} Jahre (jetzt ${r.have})`, hint: "Lebensjahr-Missionen erledigen, dann +1 Jahr", tab: null },
    gesundheit: { text: `Gesundheit auf ${r.need} bringen`, hint: "Arzt, Essen, Schlaf, Sport", target: "arzt", point: "anmeldung", tab: "leben", sub: "freizeit" },
    bildung: { text: `Bildung auf ${r.need} steigern`, hint: "Kurse an der Volkshochschule", target: "vhs", point: "kurs", tab: "amt" },
    daysInRank: { text: `${plural(r.need, "Tag", "Tage")} Erfahrung im Amt (${r.have}/${r.need})`, hint: "Tage vergehen lassen, weiter arbeiten", ...w },
    erfahrung: { text: `Erfahrung auf ${r.need} steigern`, hint: "Am Arbeitsplatz arbeiten", ...w },
    ansehen: { text: `Ansehen auf ${r.need} steigern`, hint: "Gute Arbeit, Pressearbeit", target: "presse", point: "redaktion", tab: "amt" },
    beliebtheit: { text: `Beliebtheit auf ${r.need} steigern`, hint: "Social Media, Bürgernähe, Presse", target: "presse", point: "redaktion", tab: "amt" },
    netzwerk: { text: `Netzwerk auf ${r.need} ausbauen`, hint: "Kneipe, Partei, Kontakte zu Mitspielern", target: "kneipe", point: "stammtisch", tab: "welt", sub: "mitspieler" },
    loyalitaet: { text: `Parteiloyalität auf ${r.need} steigern`, hint: "Parteiarbeit im Parteihaus", target: "partei", point: "ortsverein", tab: "amt" },
    party: { text: "Einer Partei beitreten", hint: "Im Parteihaus oder in der Karriere-App", target: "partei", point: "ortsverein", tab: "amt" },
  };
  if (map[r.key]) return { id: "req-" + r.key, done: r.ok, ...map[r.key], have: r.have, need: r.need };
  // Kurse
  return { id: "req-" + r.key, done: r.ok, text: r.label.replace("Kurs: ", "Kurs abschließen: "), hint: "Anmelden und alle Termine an der VHS besuchen", target: "vhs", point: "kurs", tab: "amt" };
}

// Abschluss-Schritt eines Kapitels (der Weg in den nächsten Rang)
function finalStep(g, p) {
  const r = p.rank;
  const reg = g.election.reg;
  if (reg) return { id: "wahl", text: `Wahlkampf führen · ${TIER_LABEL[reg.tier]} am ${fmtDay(reg.day)}`, hint: "Plakate, Haustür, Spenden, TV-Duell", target: "partei", point: "wahlkampf", tab: "amt" };
  switch (r) {
    case 0:
      return { id: "minijob", text: "Einen Minijob finden", hint: "Stellenaushang im Jobcenter: „Minijob suchen“", target: "jobcenter", point: "aushang", tab: "amt", action: "minijob_suchen" };
    case 1: {
      const open = (p.flags.bewerbungen || []).filter((x) => x.kind === "praktikum").length;
      return { id: "praktikum", text: open ? `Auf Antwort warten (${open} Bewerbung${open > 1 ? "en" : ""} offen) oder weitere schreiben` : "Bewerbung für ein Praktikum schreiben", hint: "Stellenaushang im Jobcenter oder Laptop zu Hause", target: "jobcenter", point: "aushang", tab: "amt", action: "bewerbung" };
    }
    case 2:
      return { id: "sb", text: "Auf die Sachbearbeiter-Stelle bewerben", hint: "Stellenaushang im Jobcenter", target: "jobcenter", point: "aushang", tab: "amt", action: "bewerbung_sb" };
    case 3:
    case 4:
    case 5: {
      const t = tierForRank(r);
      return { id: "kandidatur", text: `Kandidatur anmelden · ${TIER_LABEL[t]} (${fmtDay(electionFor(g, t))})`, hint: "Im Parteihaus oder in der Karriere-App", target: "partei", point: "wahlkampf", tab: "amt", action: "wahl_anmelden" };
    }
    case 6:
      return { id: "ministerium", text: "Bei der Regierungsspitze um ein Ministerium werben", hint: "Kabinettssaal in den Ministerien", target: "ministerien", point: "kabinett", tab: "amt", action: "mi_bewerben" };
    case 7:
      return g.election.kanzlerKandidat
        ? { id: "kanzler", text: "Kanzlerwahl nach der nächsten Bundestagswahl abwarten", hint: "Oder: Konstruktives Misstrauensvotum", target: "bundestag", point: "pult", tab: "amt" }
        : { id: "kanzler", text: "Als Kanzlerkandidat antreten oder Misstrauensvotum stellen", hint: "Rednerpult im Bundestag", target: "bundestag", point: "pult", tab: "amt", action: "ka_kandidatur" };
    case 8:
      return { id: "praesident", text: `Für die Präsidentschaft kandidieren (${fmtDay(electionFor(g, "praesident"))})`, hint: "Parteihaus: Wahlkampf", target: "partei", point: "wahlkampf", tab: "amt", action: "wahl_anmelden" };
    default:
      return null;
  }
}

export function mainMission(g) {
  const p = g.player;
  const rank = p.rank;
  // Kindheit und Jugend: die Lebensjahr-Missionen sind die Hauptmission
  if ((p.alter ?? 30) < 18) {
    const L = lifeStatus(g);
    return { chapter: L.alter, title: `${L.stage.name} · ${plural(L.alter, "Jahr", "Jahre")}`, intro: "Erledige die Aufgaben dieses Lebensjahres, dann wirst du ein Jahr älter.", steps: L.steps, current: L.current, progress: L.steps.filter((s) => s.done).length, total: L.steps.length, life: true };
  }
  let ch = CHAPTERS[rank];
  const steps = [];
  // Mit festem Beruf aus der Jobbörse ist man nicht „ganz unten“ (Bericht T1-02): Das Kapitel zeigt den Job,
  // sein nächster Schritt ist die Beförderung. Der Weg in die Politik bleibt als Option darunter.
  const job = rank <= 1 && p.job && currentJob(p);
  if (job) {
    ch = { title: "Im Beruf", intro: `Du arbeitest als ${jobLabel(p)}. Arbeite zuverlässig, steig auf – und wenn du willst, beginnst du nebenbei mit der Politik.` };
    const ps = promoStatus(p);
    const top = p.job.level >= 4;
    steps.push({ id: "beruf", text: top ? "Höchste Stufe im Beruf erreicht" : ps.ok ? "Beförderung ansprechen" : `Beförderung: ${ps.why}`, hint: `Arbeiten ${PLACE[job.place] || ""}`.trim(), done: top, target: job.place, tab: "leben", sub: "jobs", action: ps.ok ? "job_befoerderung" : undefined });
  }
  if (rank === 0) {
    // Mit festem Beruf (eigener Lohn) ist der Bürgergeld-Antrag kein Ziel mehr – ein laufender Antrag bleibt sichtbar
    // Mit Ausbildung oder Studium (ab Abitur) zuerst einen Job im eigenen Beruf suchen
    if (!p.job && eduN(p.edu?.level) >= 4) steps.push({ id: "jobsuche", text: "Einen Job in deinem Beruf suchen", hint: "Handy → Leben → Jobs (Jobbörse)", done: !!p.job, tab: "leben", sub: "jobs" });
    if (!p.job) steps.push({ id: "bg", text: "Bürgergeld beantragen", hint: "Jobcenter, Schalter 1", done: p.bg.status !== "none", target: "jobcenter", point: "schalter1", form: true });
    if (p.bg.status === "nachforderung") steps.push({ id: "nachreichen", text: `Fehlende Unterlagen nachreichen (bis ${fmtDate(p.bg.deadline)})`, hint: "Jobcenter, Schalter 1", done: false, target: "jobcenter", point: "schalter1", tab: "amt" });
  }
  // Hauptaufträge des Kapitels (2.2): kleine Geschichten in der Stadt, vor den Voraussetzungen
  steps.push(...storySteps(g));
  if (rank < 9) {
    // aktive Voraussetzungen zuerst, „Tage im Amt“ läuft nebenher
    const reqs = reqStatus(g, p, rank + 1).map((r) => reqStep(g, r, rank));
    steps.push(...reqs.filter((x) => x.id !== "req-daysInRank"), ...reqs.filter((x) => x.id === "req-daysInRank").map((x) => ({ ...x, passive: true })));
    const f = finalStep(g, p);
    if (f) steps.push({ ...f, done: false, final: true });
  } else {
    const n = g.nation;
    steps.push({ id: "zufr", text: `Zufriedenheit über 55 % halten (${Math.round(n.zufriedenheit)} %)`, hint: "Reden, Reformen, Krisen lösen", done: n.zufriedenheit >= 55, target: "praesidialamt", point: "amtszimmer", tab: "staat", sub: "lage" });
    steps.push({ id: "krisen", text: "Alle Krisen entschärfen", hint: "Krisenstab im Präsidialamt", done: !g.crises.length, target: "praesidialamt", point: "amtszimmer", tab: "staat", sub: "krisen" });
    steps.push({ id: "kasse", text: "Staatshaushalt ohne Defizit", hint: "Haushalt und Reformen", done: (n.saldo || 0) >= 0, target: "bundestag", point: "pult", tab: "staat" });
    steps.push({ id: "wiederwahl", text: `Wiederwahl am ${fmtDay(electionFor(g, "praesident"))}`, hint: "Beliebt bleiben", done: false, target: "praesidialamt", point: "amtszimmer", tab: "amt", final: true });
  }
  // mit Beruf steht der Job vorn, der Minijob ist nur noch der optionale Einstieg in die Politik
  if (job) {
    const f = steps.find((st) => st.final);
    if (f && f.id === "minijob") f.text = "Politik (optional): Minijob als Einstieg – neben dem Job erlaubt";
  }
  const current = steps.find((s) => !s.done && !s.passive) || steps.find((s) => !s.done) || null;
  return { chapter: rank + 1, title: ch.title, intro: ch.intro, steps, current, progress: steps.filter((s) => s.done).length, total: steps.length };
}

// Tagesziele (dringende Dinge), jeweils mit Ort in der Stadt
export function dailyGoals(g) {
  const p = g.player;
  const out = [];
  const add = (o) => out.push(o);
  if (p.hunger < 35) add({ id: "hunger", icon: "utensils", tone: "bad", text: p.vorrat ? `Hunger! Iss etwas (${plural(p.vorrat, "Mahlzeit", "Mahlzeiten")} im Vorrat).` : "Hunger und kein Vorrat. Einkaufen gehen!", target: p.vorrat ? "home" : "markt", point: p.vorrat ? "kueche" : "regal-frisch", tab: "leben", sub: "essen" });
  if (p.energie < 15) add({ id: "energie", icon: "bed", tone: "warn", text: "Du bist erschöpft. Schlafen gehen.", target: "home", point: "bett", tab: "leben" });
  if (p.bg.status === "none" && p.rank === 0 && !p.job && (p.alter ?? 30) >= 18) add({ id: "bg", icon: "file", tone: "warn", text: "Du hast noch keinen Bürgergeld-Antrag gestellt.", target: "jobcenter", point: "schalter1", form: true });
  if (p.bg.status === "nachforderung") add({ id: "nachf", icon: "file", tone: "bad", text: `Jobcenter wartet auf Unterlagen (Frist ${fmtDate(p.bg.deadline)}).`, target: "jobcenter", point: "schalter1", tab: "amt" });
  if (p.bg.termin && p.bg.status === "bewilligt" && p.bg.termin.day === g.day) add({ id: "termin", icon: "calendar", tone: "bad", text: `Heute Jobcenter-Termin um ${p.bg.termin.zeit} Uhr!`, target: "jobcenter", point: "zimmer", tab: "amt" });
  if (p.bg.needsVM) add({ id: "vm", icon: "alert", tone: "bad", text: "Veränderungsmitteilung fehlt! Melde deinen Job beim Jobcenter.", target: "jobcenter", point: "schalter1", tab: "amt" });
  const job = currentJob(p);
  if (job && isWorkday(job, g.day) && !g.today.job_arbeiten && (g.clock ?? 7) <= jobZeit(job).von + 2) add({ id: "arbeit", icon: "briefcase", tone: (g.clock ?? 7) > jobZeit(job).von ? "bad" : "warn", text: `Arbeit heute ${fmtHour(jobZeit(job).von)}–${fmtHour(jobZeit(job).bis)} Uhr ${PLACE[job.place] || ""}.`, target: job.place, tab: "leben", sub: "jobs" });
  if (p.rank === 1 && p.flags.schichten?.includes(weekday(g.day)) && !g.today.schicht) add({ id: "schicht", icon: "briefcase", tone: "warn", text: "Heute ist Schichttag im Getränkemarkt.", target: "getraenke", point: "kasse", tab: "amt" });
  if (p.rank === 2 && g.tasks.some((t) => t.due <= g.day)) add({ id: "tasks", icon: "briefcase", tone: "warn", text: "Aufgaben im Rathaus sind heute fällig.", target: "rathaus", point: "praktikum", tab: "amt" });
  if (p.rank === 3 && g.akten.length) add({ id: "akten", icon: "file", tone: "neutral", text: `${g.akten.length} Akten auf deinem Schreibtisch.`, target: "jobcenter", point: "schreibtisch", tab: "amt" });
  const ob = openBills(g);
  const over = ob.filter((b) => b.stage > 0 || b.due <= g.day + 2);
  if (over.length) add({ id: "bills", icon: "wallet", tone: over.some((b) => b.stage > 0) ? "bad" : "warn", text: `${over.length} Rechnung(en) fällig oder angemahnt.`, target: "sparkasse", point: "automat", tab: "leben", sub: "finanzen" });
  if (g.election.reg) add({ id: "wahl", icon: "vote", tone: "neutral", text: `Wahlkampf läuft: Wahl am ${fmtDay(g.election.reg.day)}.`, target: "partei", point: "wahlkampf", tab: "amt" });
  if (g.crises.some((c) => crisisDecider(g, c) === "p")) add({ id: "krise", icon: "alert", tone: "bad", text: "Eine Krise wartet auf deine Entscheidung.", target: p.rank >= 9 ? "praesidialamt" : p.rank >= 7 ? "ministerien" : "rathaus", tab: "staat", sub: "krisen" });
  if (p.course && !g.today.kurs && !isWeekend(g.day)) add({ id: "kurs", icon: "grad", tone: "neutral", text: `Kurstermin möglich: ${D.COURSES[p.course.id].name}.`, target: "vhs", point: "kurs", tab: "amt" });
  if (p.rank >= 6 && g.votes.some((v) => !v.playerVote)) add({ id: "votes", icon: "vote", tone: "neutral", text: "Offene Abstimmungen im Plenum.", target: "bundestag", point: "tribuene", tab: "staat", sub: "gesetze" });
  if (p.money < 0) add({ id: "minus", icon: "wallet", tone: "bad", text: `Konto im Minus (Dispo ${fmtEUR(dispo(p))}). Dispozinsen laufen.`, target: "sparkasse", point: "kredit", tab: "leben", sub: "finanzen" });
  if (g.social?.deal) add({ id: "deal", icon: "video", tone: "warn", text: `Werbeclip für ${g.social.deal.brand} drehen (${fmtEUR(g.social.deal.pay)}).`, tab: "klipp" });
  else if (g.social?.offers?.length) add({ id: "offers", icon: "video", tone: "neutral", text: `${g.social.offers.length} Kooperationsanfrage(n) auf Klipp.`, tab: "klipp" });
  const unread = g.mail.filter((m) => !m.read).length;
  // Briefe lesen Kleinkinder noch nicht selbst – das machen Mama und Papa
  if (unread && (p.alter ?? 30) >= 6) add({ id: "post", icon: "mail", tone: "neutral", text: `${unread} ungelesene Brief${unread > 1 ? "e" : ""} im Briefkasten.`, target: "home", point: "post", tab: "post" });
  return out;
}

// Welches Ziel wird verfolgt? Gewähltes Ziel, sonst dringendes Tagesziel, sonst Story
export function focusObjective(g, trackedId) {
  const m = mainMission(g);
  const d = dailyGoals(g);
  const life = m.life ? [] : lifeStatus(g).steps.filter((s) => !s.done).map((x) => ({ ...x, kind: "life" }));
  const all = [...(m.current ? [{ ...m.current, kind: "main" }] : []), ...d.map((x) => ({ ...x, kind: "daily" })), ...life];
  if (trackedId) {
    const t = all.find((x) => x.kind + ":" + x.id === trackedId);
    if (t) return t;
  }
  return all.find((x) => x.kind === "daily" && x.tone === "bad" && x.id !== "post") || all[0] || null;
}

// Ein Ziel öffnen (Handy-App oder Formular)
export function openGoal(ctx, goal) {
  if (!goal) return;
  if (goal.story?.k === "talk") return ctx.openStory?.(goal);
  if (goal.form) return ctx.openForm();
  if (goal.tab) {
    ctx.setTab(goal.tab);
    if (goal.sub) ctx.setSub(goal.tab, goal.sub);
  }
}
