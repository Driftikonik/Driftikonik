// =====================================================================
//  Live-Pressekonferenz: Journalisten fragen, du antwortest unter Zeitdruck
//  Fragen entstehen aus der aktuellen Lage (Wirtschaft, Gesetze, Skandale,
//  Krisen, eigenes Leben). Am Ende: Schlagzeile, Medienecho, Werte.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { fx, log, addNews, addMail, lawActive } from "./engine.js";
import { pick, rint, fmtEUR } from "./util.js";
import { garage, CARS } from "./cars.js";

export const PRESS_SECONDS = 14;
const OUTLETS = [
  { name: "Miriam Krüger", org: "Kesselbacher Tagesblatt" },
  { name: "Sinan Aydin", org: "Der Beobachter" },
  { name: "Jana Weber", org: "Kessel-TV" },
  { name: "Tom Brandt", org: "Radio Kessel 98,4" },
  { name: "@newsdaily", org: "Klipp-Nachrichten" },
];
// Antworttypen: s = sachlich, e = empathisch, a = ausweichend, k = Angriff
const STYLE = {
  s: { label: "Sachlich mit Zahlen", tone: "sachlich" },
  e: { label: "Empathisch, nah an den Menschen", tone: "empathisch" },
  a: { label: "Ausweichen", tone: "ausweichend" },
  k: { label: "Zum Gegenangriff übergehen", tone: "angriff" },
};

// Fragenpool je nach Lage. score: Wirkung je Antworttyp (−2 … +2)
function questions(g) {
  const n = g.nation;
  const p = g.player;
  const law = Object.entries(g.laws).filter(([, v]) => v.active).sort((a, b) => (b[1].day || 0) - (a[1].day || 0))[0];
  const crisis = g.crises[0];
  const Q = [];
  const add = (w, text, answers) => w > 0 && Q.push({ w, text, answers });
  add(n.arbeitslosigkeit > 6.5 ? 2 : 0.6, `Die Arbeitslosigkeit liegt bei ${n.arbeitslosigkeit.toFixed(1)} %. Was ist Ihr Plan für die Menschen ohne Job?`, {
    s: { text: "Wir investieren gezielt in Weiterbildung und Infrastruktur – das schafft nachweislich Stellen.", score: 1.5 },
    e: { text: "Hinter jeder Zahl steckt ein Schicksal. Ich war selbst im Jobcenter, ich weiß, wie sich das anfühlt.", score: p.bgId ? 2 : 1 },
    a: { text: "Dazu werden wir zu gegebener Zeit Vorschläge machen.", score: -1.5 },
    k: { text: "Die Opposition hat jahrelang nichts getan – jetzt räumen wir auf.", score: 0 },
  });
  add(n.inflation > 3 ? 2 : 0.5, `Die Preise steigen um ${n.inflation.toFixed(1)} %. Viele können sich den Wocheneinkauf kaum leisten. Was tun Sie?`, {
    s: { text: "Wir entlasten gezielt untere Einkommen und prüfen die Mehrwertsteuer auf Lebensmittel.", score: 1.5 },
    e: { text: "Ich höre das jeden Tag auf dem Markt. Das ist meine oberste Priorität.", score: 1 },
    a: { text: "Die Inflation ist ein globales Phänomen.", score: -1 },
    k: { text: "Schuld sind die Konzerne, die sich die Taschen vollmachen!", score: 0.5 },
  });
  if (law)
    add(1.6, `Ihr Lager hat „${D.LAWS[law[0]]?.name}“ durchgebracht. Kritiker sagen, das sei an den Menschen vorbei beschlossen. Ihre Antwort?`, {
      s: { text: "Die Folgen sind durchgerechnet. In einem Jahr sehen alle die Wirkung.", score: 1 },
      e: { text: "Ich nehme die Sorgen ernst und lade alle Kritiker zum Bürgerdialog ein.", score: 1.5 },
      a: { text: "Gesetze sind Gemeinschaftswerk. Fragen Sie das Ministerium.", score: -1 },
      k: { text: "Die Kritiker hatten keine eigene Idee.", score: -0.5 },
    });
  add(p.hidden.verdacht > 30 || p.stats.skandale > 0 ? 2.4 : 0, "Uns liegen Hinweise auf Treffen mit Lobbyisten vor. Haben Sie Geld oder Vorteile angenommen?", {
    s: { text: "Alle Termine stehen im Lobbyregister. Ich lege meinen Kalender offen.", score: p.hidden.korruption > 30 ? -0.5 : 2, eff: { verdacht: p.hidden.korruption > 30 ? 4 : -6 } },
    e: { text: "Ich verstehe das Misstrauen. Ich habe nichts zu verbergen.", score: 0.5, eff: { verdacht: -2 } },
    a: { text: "Zu laufenden Vorgängen äußere ich mich nicht.", score: -2, eff: { verdacht: 6 } },
    k: { text: "Das ist eine Schmutzkampagne Ihres Blattes!", score: -1, eff: { verdacht: 3 }, rel: -10 },
  });
  if (crisis)
    add(2.2, `Zur Lage: „${D.CRISES[crisis.type]?.name || "Krise"}“. Haben Sie die Situation im Griff?`, {
      s: { text: "Der Krisenstab tagt, die Mittel sind freigegeben, die Lage stabilisiert sich.", score: 1.5 },
      e: { text: "Ich war heute vor Ort. Den Helferinnen und Helfern gilt mein Dank.", score: 2 },
      a: { text: "Wir beobachten die Lage aufmerksam.", score: -2 },
      k: { text: "Die Vorgängerregierung hat den Schutz verschlafen.", score: -0.5 },
    });
  const fancy = garage(p).find((c) => ["gt", "suv"].includes(c.model));
  if (fancy)
    add(1.2, `Sie fahren einen ${CARS[fancy.model].name}. Passt das zu Ihren Reden über soziale Gerechtigkeit?`, {
      s: { text: "Ich habe das Auto von meinem eigenen, versteuerten Geld gekauft.", score: 0 },
      e: { text: "Berechtigte Frage. Ich fahre ab morgen öfter mit dem Bus.", score: 1.5 },
      a: { text: "Mein Privatleben ist kein Thema.", score: -1 },
      k: { text: "Neid ist keine Politik!", score: -1.5 },
    });
  if (p.reno)
    add(1, "Sie sanieren selbst ein altes Haus im Lindenweg. Wird da gerade Wahlkampf mit dem Farbroller gemacht?", {
      s: { text: "Ich renoviere, weil es günstiger ist. Jede Steckdose habe ich selbst verlegt.", score: 1 },
      e: { text: "Viele Familien kennen das. Wohnen muss bezahlbar bleiben.", score: 1.5 },
      a: { text: "Kein Kommentar.", score: -0.5 },
      k: { text: "Sie suchen verzweifelt nach Themen.", score: -1 },
    });
  add(n.est > 30 || n.mwst > 19 ? 1.8 : 0.4, "Planen Sie weitere Steuererhöhungen?", {
    s: { text: "Nein. Wir schließen Schlupflöcher, statt Steuern zu erhöhen.", score: 1 },
    e: { text: "Die arbeitende Mitte darf nicht weiter belastet werden.", score: 1.5 },
    a: { text: "Wir schließen grundsätzlich nichts aus.", score: -1.5 },
    k: { text: "Fragen Sie lieber, wer den Haushalt ruiniert hat!", score: 0 },
  });
  add(p.followers > 3000 ? 1.2 : 0.3, `Sie haben ${Math.round(p.followers).toLocaleString("de-DE")} Follower auf Klipp. Ist Politik jetzt nur noch Show?`, {
    s: { text: "Ich erkläre dort Gesetze in 60 Sekunden – das erreicht junge Leute.", score: 1.5 },
    e: { text: "Ich will nahbar sein. Viele schreiben mir ihre Sorgen direkt.", score: 1 },
    a: { text: "Das macht mein Team.", score: -1 },
    k: { text: "Die klassischen Medien sind nur neidisch auf die Reichweite.", score: -0.5 },
  });
  add(1, "Was sagen Sie den Menschen, die sich von der Politik vergessen fühlen?", {
    s: { text: "Wir haben das Sozialticket und die Sprechstunden ausgebaut. Kommen Sie vorbei.", score: 1 },
    e: { text: "Ich höre Sie. Ich komme selbst aus einfachen Verhältnissen.", score: 2 },
    a: { text: "Die Politik arbeitet für alle.", score: -1.5 },
    k: { text: "Wer sich vergessen fühlt, sollte die anderen Parteien fragen.", score: -1 },
  });
  if (lawActive(g, "klima") || lawActive(g, "tempolimit"))
    add(1, "Die Autofahrer sind sauer über Tempolimit und CO₂-Preis. Bleiben Sie hart?", {
      s: { text: "Ja. Die Ladesäulen in der Stadt werden schon gut genutzt.", score: 1 },
      e: { text: "Wir machen den Umstieg sozial, mit Prämien für kleine Einkommen.", score: 1.5 },
      a: { text: "Das ist eine Frage für den Verkehrsausschuss.", score: -1 },
      k: { text: "Wer gegen Klimaschutz ist, ist gegen unsere Kinder.", score: -0.5 },
    });
  return Q;
}

export function canPress(g) {
  const p = g.player;
  if (p.rank < 4) return "Ab Rang Stadtrat (vorher interessiert sich die Presse kaum für dich)";
  if (g.today.presse_konferenz) return "Heute schon eine Pressekonferenz gegeben";
  if (p.energie < 20) return "Zu wenig Energie (20 nötig)";
  return true;
}
export function pressSetup(g, n = 4) {
  const pool = questions(g);
  const out = [];
  while (out.length < n && pool.length) {
    const tot = pool.reduce((s, q) => s + q.w, 0);
    let r = Math.random() * tot;
    const i = pool.findIndex((q) => (r -= q.w) <= 0);
    out.push(pool.splice(i < 0 ? 0 : i, 1)[0]);
  }
  const journalists = [...OUTLETS].sort(() => Math.random() - 0.5);
  const net = g.network?.contacts?.filter((c) => c.type === "journalist") || [];
  return out.map((q, i) => {
    const j = journalists[i % journalists.length];
    const friend = net.find((c) => c.org === j.org);
    return { ...q, journalist: friend ? { name: friend.name, org: friend.org, rel: friend.rel } : j, styles: Object.keys(STYLE).map((k) => ({ k, ...STYLE[k], ...q.answers[k] })) };
  });
}
// answers: [{ k, score, eff } | null (Schweigen)]
export function pressFinish(g, qs, answers) {
  const p = g.player;
  const out = [];
  let total = 0;
  answers.forEach((a, i) => {
    if (!a) {
      total -= 2;
      return;
    }
    // Befreundete Journalisten stellen freundlichere Nachfragen
    const bonus = (qs[i].journalist.rel || 0) > 60 ? 0.4 : 0;
    total += a.score + bonus;
    if (a.eff) fx(p, a.eff, out, g);
    const c = g.network?.contacts?.find((x) => x.name === qs[i].journalist.name);
    if (c && a.rel) c.rel = Math.max(0, c.rel + a.rel);
  });
  const avg = total / Math.max(1, answers.length);
  const scale = 1 + p.rank * 0.12;
  fx(p, { beliebtheit: avg * 1.6 * scale, ansehen: avg * 1.2 * scale, energie: -20, stress: avg < 0 ? 8 : 3, followers: Math.max(0, Math.round(avg * 40 * p.rank)) }, out, g);
  if (p.party) g.nation.polls[p.party] = Math.max(1, Math.min(60, g.nation.polls[p.party] + avg * 0.15));
  g.today.presse_konferenz = true;
  p.flags.pressCount = (p.flags.pressCount || 0) + 1;
  const name = `${p.vorname} ${p.nachname}`;
  const headline =
    avg >= 1.3 ? pick([`Souverän: ${name} überzeugt vor der Hauptstadtpresse`, `„Endlich klare Worte“ – ${name} glänzt bei Pressekonferenz`])
      : avg >= 0.4 ? pick([`${name} stellt sich den Fragen der Presse`, `Solider Auftritt von ${name}`])
      : avg > -0.6 ? pick([`${name} bleibt vage`, `Viele Fragen offen nach Pressekonferenz von ${name}`])
      : pick([`Desaster: ${name} weicht allen Fragen aus`, `Pressekonferenz von ${name} endet im Eklat`]);
  addNews(g, headline, "tagesblatt", avg >= 0.4 ? "good" : avg > -0.6 ? "neutral" : "bad", "p");
  addMail(g, { from: "Pressestelle", subject: `Medienecho: ${headline}`, body: `Zusammenfassung der heutigen Pressekonferenz:\n\n${qs.map((q, i) => `• ${q.journalist.org}: ${answers[i] ? STYLE[answers[i].k].label : "keine Antwort"}`).join("\n")}\n\nBewertung der Pressestelle: ${avg >= 1.3 ? "sehr gut" : avg >= 0.4 ? "gut" : avg > -0.6 ? "durchwachsen" : "schlecht"}.` });
  log(g, "politik", `Pressekonferenz: ${headline}`, avg >= 0.4 ? "good" : "bad");
  return { avg, headline, deltas: out };
}
