// =====================================================================
//  Echte Gespräche: Bürgerinnen, Bürger und Abgeordnete
//  Jedes Gespräch ist ein kleiner Dialogbaum mit Antwortmöglichkeiten.
//  Wirkung: Beziehung, Beliebtheit, Ansehen, Netzwerk, Umfragen.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { fx, log, person, fullName, lawActive } from "./engine.js";
import { clamp, pick } from "./util.js";
import { citizenProfile, contactOf, meet, canRomance, DATE_SPOTS } from "./romance.js";
import { genderOf, lifeMark } from "./life.js";
import * as L from "./world/layout.js";
import { storyScript, storyAdvance } from "./story.js";
// „Zum Jobcenter“, „Zur Sparkasse“, „Zu den Ministerien“ (vorher immer „Zur …“, Bericht V-12)
const zuOrt = (name) => (/^Ministerien/.test(name) ? "Zu den" : /^(Sparkasse|Schule|Redaktion|Fahrschule|Kita|Bibliothek|Polizei|Wache|Kirche|Werkstatt|Bäckerei|Apotheke|Post|Bank|Klinik|Praxis|Universität|Hochschule|Börse|Tafel|Kneipe|Bar|Halle|Tankstelle)/.test(name) ? "Zur" : "Zum");


// Passant/in für das Panel über der Figur: dieselbe Person wie im Gespräch und als 3D-Figur
// (vorher wechselte hier der Name wöchentlich und der Beruf passte nicht zum Geschlecht –
// „Kevin · Lehrerin“, im Gespräch stand dann ein anderer Name)
export function citizenOf(g, i) {
  const c = citizenProfile(i);
  return { name: c.name, job: c.job, alter: c.alter, gender: c.gender, seed: c.seed };
}
const politician = (p) => p.rank >= 4;

// Themen von Bürgern: abhängig von der Lage im Land
function citizenTopics(g) {
  const n = g.nation;
  const p = g.player;
  const t = [
    { id: "miete", say: "Die Miete frisst mich auf. Fast die Hälfte meines Lohns geht für die Wohnung drauf.", w: lawActive(g, "mietbremse") ? 0.4 : 1.4 },
    { id: "freibad", say: "Warum ist das Freibad schon wieder geschlossen? Die Kinder haben im Sommer nichts zu tun.", w: g.city.projects?.freibad?.done ? 0.1 : 1 },
    { id: "bus", say: "Der Bus kommt nie pünktlich. Ich komme jeden zweiten Tag zu spät zur Arbeit.", w: lawActive(g, "ticket") ? 0.5 : 1 },
    { id: "jobcenter", say: "Ich warte seit drei Wochen auf meinen Bescheid vom Jobcenter. Wovon soll ich die Miete zahlen?", w: 0.6 + n.arbeitslosigkeit / 10 },
    { id: "steuern", say: "Schon wieder höhere Abgaben? Am Monatsende bleibt mir nichts mehr übrig.", w: n.est > 30 || n.mwst > 19 ? 2 : 0.3 },
    { id: "sicherheit", say: "Abends fühle ich mich im Park nicht mehr sicher. Wo ist die Polizei?", w: n.sicherheit < 55 ? 1.6 : 0.4 },
    { id: "klima", say: "Wann kommen endlich Ladesäulen und mehr Bäume in die Innenstadt?", w: lawActive(g, "klima") ? 0.3 : 0.9 },
    { id: "fan", say: `Sie sind doch ${p.vorname} aus den Klipp-Videos! Ich schaue jedes!`, w: p.followers > 5000 ? 1.5 : 0 },
  ];
  return t;
}
function pickW(list, seed) {
  const tot = list.reduce((s, x) => s + x.w, 0);
  let r = ((seed % 1000) / 1000) * tot;
  for (const x of list) if ((r -= x.w) <= 0) return x;
  return list[0];
}

// Antwortsätze: sinnvoll je nach Rang (Bürger vs. Politiker)
function citizenNodes(g, topic, opts) {
  const p = g.player;
  const pol = politician(p);
  const party = p.party ? D.PARTIES[p.party].name : null;
  const nodes = {
    start: {
      say: topic.say,
      options: [
        { label: "Zuhören und nachfragen", reply: "Danke, dass Sie mir wirklich zuhören. Das macht sonst keiner.", eff: { rel: 8, me: { beliebtheit: pol ? 1.2 : 0.4, psyche: 1 } }, next: "konkret" },
        pol
          ? { label: "Konkrete Hilfe versprechen", reply: "Ich nehme Sie beim Wort! Ich erzähle das allen in der Nachbarschaft.", eff: { rel: 14, me: { beliebtheit: 2, ansehen: -0.5 }, promise: topic.id }, next: "ende_gut" }
          : { label: "Gemeinsam schimpfen", reply: "Endlich mal jemand, der es ausspricht!", eff: { rel: 6, me: { psyche: 1.5, stress: -1 } }, next: "ende_gut" },
        { label: "Keine Zeit, sorry", reply: "Typisch. Keiner hat Zeit für uns.", eff: { rel: -10, me: { beliebtheit: pol ? -1.5 : -0.3 } }, next: "ende_schlecht" },
      ],
    },
    konkret: {
      say: pol ? "Und was wollen Sie konkret dagegen tun?" : "Haben Sie eine Idee, was man da machen kann?",
      options: [
        pol
          ? { label: "Ehrlich: Das dauert, aber ich setze mich ein", reply: "Ehrlichkeit ist selten. Sie haben meine Stimme.", eff: { rel: 8, me: { ansehen: 1.2, beliebtheit: 0.8 } }, next: "ende_gut" }
          : { label: "Tipp geben: Widerspruch einlegen, Beratung im Rathaus", reply: "Das probiere ich morgen gleich. Danke!", eff: { rel: 8, me: { netzwerk: 0.5, karma: 2 } }, next: "ende_gut" },
        party
          ? { label: `Für die ${party} werben`, reply: opts.fit >= 0 ? "Hm, die klingen gar nicht so schlecht. Ich schau mir das an." : "Die? Niemals. Die haben uns das doch eingebrockt.", eff: { rel: opts.fit >= 0 ? 4 : -6, me: { beliebtheit: opts.fit >= 0 ? 0.6 : -0.4 }, poll: opts.fit >= 0 ? 0.08 : -0.04 }, next: opts.fit >= 0 ? "ende_gut" : "ende_schlecht" }
          : { label: "Zur Bürgersprechstunde einladen", reply: "Gute Idee, da gehe ich hin.", eff: { rel: 5, me: { netzwerk: 0.4 } }, next: "ende_gut" },
        { label: "Die Schuld auf „die da oben“ schieben", reply: "Genau! Die da oben machen doch, was sie wollen.", eff: { rel: 4, me: { beliebtheit: 0.5, ansehen: -1 } }, next: "ende_gut" },
      ],
    },
    ende_gut: { say: "Schönen Tag noch – und danke fürs Gespräch!", end: true, mood: 1 },
    ende_schlecht: { say: "Na dann. Wiedersehen.", end: true, mood: -1 },
  };
  if (topic.id === "fan") {
    nodes.start.options = [
      { label: "Selfie zusammen machen", reply: "Das poste ich sofort! Meine Freunde werden ausflippen.", eff: { rel: 12, me: { followers: 25 + Math.round(p.followers * 0.002), beliebtheit: 0.8 } }, next: "ende_gut" },
      { label: "Danke! Was soll ich als Nächstes drehen?", reply: "Mehr Behördenalltag! Das ist so echt.", eff: { rel: 8, me: { psyche: 2 } }, next: "ende_gut" },
      { label: "Ich bin privat hier", reply: "Oh. Okay … Entschuldigung.", eff: { rel: -6, me: { beliebtheit: -0.5 } }, next: "ende_schlecht" },
    ];
  }
  return nodes;
}

// Abgeordnete und Kommunalpolitik: Abstimmungen, Deals, Gerüchte
function politicianNodes(g, b) {
  const p = g.player;
  const same = p.party && p.party === b.party;
  const vote = g.votes?.find((v) => !v.done && !v.result) || null;
  const law = vote ? vote.title || D.LAWS[vote.lawId]?.name : null;
  const komp = (p.hidden.kompromat || []).some((k) => k === b.id || k?.id === b.id);
  const rumor = p.hidden.verdacht > 35;
  const start = {
    say: law
      ? `${same ? "Gut, dass ich Sie treffe! " : ""}Wie stehen Sie eigentlich zu „${law}“? Ich zähle gerade die Stimmen.`
      : rumor
      ? "Man hört ja so einiges über Sie in den Fluren … Stimmt das mit den Lobbykontakten?"
      : `${same ? "Na, Parteifreund!" : "Guten Tag."} Sollten wir nicht öfter zusammenarbeiten, statt uns im Plenum anzuschreien?`,
    options: [],
  };
  if (law) {
    start.options.push(
      { label: "Unterstützung zusagen – gegen eine Gegenleistung", reply: "Abgemacht. Bei Ihrem nächsten Antrag stehe ich auf Ihrer Seite.", eff: { rel: 12, ally: true, me: { netzwerk: 1.5, loyalitaet: same ? 2 : -2 } }, next: "ende_gut" },
      { label: "Kritische Fragen zum Entwurf stellen", reply: "Gute Punkte. Ich nehme sie mit in die Fraktion.", eff: { rel: 4, me: { ansehen: 1, erfahrung: 0.5 } }, next: "ende_gut" },
      { label: "Klar ablehnen", reply: "Schade. Dann eben ohne Sie.", eff: { rel: -8, me: { ansehen: 0.5 } }, next: "ende_schlecht" }
    );
  } else if (rumor) {
    start.options.push(
      { label: "Alles erfunden – die Presse übertreibt", reply: "Wenn Sie das sagen … ich hoffe, Sie behalten recht.", eff: { rel: -2, me: { verdacht: 2 } }, next: "ende_schlecht" },
      { label: "Offen erklären, was passiert ist", reply: "Respekt. Das hätte ich nicht von Ihnen erwartet.", eff: { rel: 8, me: { ansehen: 1.5, verdacht: -4 } }, next: "ende_gut" },
      { label: "Gegenfrage: Und Ihre Nebeneinkünfte?", reply: "… Lassen wir das Thema lieber.", eff: { rel: -12, me: { netzwerk: -0.5 } }, next: "ende_schlecht" }
    );
  } else {
    start.options.push(
      { label: "Gemeinsames Projekt vorschlagen", reply: "Interessant. Schicken Sie mir einen Entwurf.", eff: { rel: 10, me: { netzwerk: 1.2, erfahrung: 0.4 } }, next: "ende_gut" },
      { label: "Kaffee in der Kantine anbieten", reply: "Gerne, aber nur zehn Minuten.", eff: { rel: 6, me: { psyche: 1, netzwerk: 0.6 } }, next: "ende_gut" },
      { label: "Über die eigene Partei lästern", reply: "Das bleibt aber unter uns, ja?", eff: { rel: 5, me: { loyalitaet: -4 } }, next: "ende_gut" }
    );
  }
  if (komp) start.options.push({ label: "Kompromat andeuten (Erpressung)", reply: "… Sie wissen davon? Gut. Ich bin auf Ihrer Seite. Vorerst.", eff: { rel: -25, ally: true, me: { korruption: 10, karma: -8, verdacht: 5 } }, next: "ende_schlecht" });
  return {
    start,
    ende_gut: { say: "Wir hören voneinander.", end: true, mood: 1 },
    ende_schlecht: { say: "Ich muss weiter. Wiedersehen.", end: true, mood: -1 },
  };
}

// Gespräch zusammenstellen: who = { kind: "bot", id } | { kind: "buerger", i }
// Kleinkinder (unter 3) sprechen noch nicht: winken, lächeln, brabbeln
function babyNodes(g) {
  const k = g.player.gender === "w" ? "du Kleine" : "du Kleiner";
  return {
    start: {
      say: pick([`Na, hallo, ${k}! Wo sind denn Mama und Papa?`, `Oh, wer schaut mich denn da so neugierig an? Hallo, ${k}!`]),
      options: [
        { label: "Anlächeln und winken", reply: pick(["Ach, wie süß! Da geht einem ja das Herz auf.", "Wink, wink! Was für ein kleiner Sonnenschein."]), eff: { rel: 5, contact: { rel: 5 }, me: { psyche: 2, stress: -1 } }, next: "ende_gut" },
        { label: "Brabbeln: „Ba-ba! Da!“", reply: "Ja, genau – da drüben ist ein Vogel! Ganz toll gesagt.", eff: { rel: 4, contact: { rel: 4 }, me: { psyche: 1, bildung: 0.3 } }, next: "ende_gut" },
        { label: "Schüchtern zu Mama schauen", reply: "Schon gut, ich bin ja noch ganz fremd. Tschüss!", eff: {}, next: "ende_neutral" },
      ],
    },
    ende_gut: { say: "Tschüss! Winke, winke!", end: true, mood: 1 },
    ende_neutral: { say: "Bis bald!", end: true, mood: 0 },
  };
}
// Kinder (3 bis 13) treffen Politiker und Erwachsene: keine Deals, keine Stimmenjagd
function kidBotNodes(g, b) {
  const pol = b.rank >= 4;
  const amt = D.RANKS[b.rank]?.name || "Politiker/in";
  return {
    start: {
      say: pol ? `Na, hallo! Ich bin ${fullName(b)}, ${amt}. Interessierst du dich etwa für Politik?` : pick(["Hallo, du! Na, auf dem Weg nach Hause?", "Hey! Schönes Wetter heute, oder?"]),
      options: [
        pol
          ? { label: `Fragen, was man als ${amt} macht`, reply: "Ich entscheide mit anderen, was in Kesselbach gebaut und beschlossen wird – Schulen, Busse, Spielplätze. Vielleicht machst du das später auch mal!", eff: { rel: 4, me: { bildung: 0.5, psyche: 1 } }, next: "ende_gut" }
          : { label: "Von der Schule erzählen", reply: "Toll! Und, was ist dein Lieblingsfach?", eff: { rel: 5, me: { psyche: 1 } }, next: "ende_gut" },
        { label: "Einen Wunsch sagen: mehr Spielplätze", reply: pol ? "Guter Vorschlag! Den nehme ich mit in die nächste Sitzung." : "Da hast du recht – das sage ich auch immer!", eff: { rel: 6, me: { psyche: 1.5 } }, next: "ende_gut" },
        ...(pol ? [{ label: "Um ein Autogramm bitten", reply: "Aber gern! Hier, für dich.", eff: { rel: 3, me: { psyche: 2, stress: -1 } }, next: "ende_gut" }] : []),
        { label: "Tschüss sagen", reply: "Tschüss! Pass gut auf dich auf.", eff: {}, next: "ende_neutral" },
      ],
    },
    ende_gut: { say: "Mach's gut – und viel Erfolg in der Schule!", end: true, mood: 1 },
    ende_neutral: { say: "Bis bald!", end: true, mood: 0 },
  };
}

export function talkScript(g, who) {
  const p = g.player;
  if (who.kind === "story") return storyScript(g, who);
  if (who.kind === "bot") {
    const b = person(g, who.id);
    if (!b) return null;
    const fit = p.party && b.party ? -(D.PARTY_DIST?.[p.party]?.[b.party] ?? 1) + 1 : 0;
    const voice = { gender: genderOf(b.vorname), alter: b.alter };
    const rn = D.rankName(b.rank, voice.gender);
    const role = b.rank >= 4 && b.party ? `${rn} · ${D.PARTIES[b.party]?.short}` : rn;
    if ((p.alter ?? 30) < 3) return { who, name: fullName(b), role, nodes: babyNodes(g), voice };
    if ((p.alter ?? 30) < 14) return { who, name: fullName(b), role, nodes: kidBotNodes(g, b), voice };
    if (b.rank >= 4) return { who, name: fullName(b), role, nodes: politicianNodes(g, b), voice };
    const status = b.bg?.status;
    const topic = status === "nachforderung" ? { id: "jobcenter", say: "Das Jobcenter will schon wieder Unterlagen von mir. Ich blicke da nicht mehr durch." } : pickW(citizenTopics(g), (g.day * 13 + Number(b.id.slice(1)) * 7) >>> 0);
    return { who, name: fullName(b), role: rn, nodes: citizenNodes(g, topic, { fit }), voice };
  }
  // Passant: feste Identität (passend zur 3D-Figur), Gesprächsmenü mit Flirten, Dates, Politik …
  const c = citizenProfile(who.i);
  const topic = pickW(citizenTopics(g), (c.seed + g.day * 17) >>> 0);
  const ct = contactOf(g, c.cid);
  return { who, name: c.name, role: `${c.job}, ${c.alter} Jahre${ct ? " · " + (ct.partner ? "Partner/in" : "kennt dich") : ""}`, nodes: citizenSocial(g, c, topic), voice: { gender: c.gender, alter: c.alter }, profile: c };
}

// Gesprächsmenü mit Passanten: zwei Runden, danach Abschied
function citizenSocial(g, c, topic) {
  const p = g.player;
  const ct = contactOf(g, c.cid) || { rel: 0, flirt: 0 };
  const kidNpc = c.alter < 14, kidMe = (p.alter ?? 30) < 14;
  if ((p.alter ?? 30) < 3) {
    const nodes = babyNodes(g);
    nodes.start.meet = c;
    return nodes;
  }
  const romantic = canRomance(p, c) && !p.partner;
  const du = kidNpc || kidMe || ct.rel >= 20 ? "du" : "Sie";
  const base = citizenNodes(g, topic, { fit: (c.seed % 3) - 1 });
  const target = L.BUILDINGS.filter((b) => !b.spot && b.id !== "home")[(c.seed + g.day) % 13];
  const O = {
    small: { label: "Smalltalk", reply: pick(kidNpc ? ["Ich hab heute ein Tor geschossen!", "Kennst du schon das neue Spiel? Voll cool!"] : c.alter >= 66 ? ["Früher war hier noch ein Kino, wissen Sie? Schöne Zeiten.", "Das Wetter macht meinen Knien zu schaffen, aber sonst geht's gut."] : ["Ganz gut, danke! Viel los auf der Arbeit gerade.", "Ich freu mich aufs Wochenende – Grillen am See!", "Kesselbach wird echt schöner, oder?"]), eff: { contact: { rel: 6 }, me: { psyche: 1, stress: -1 }, life: "freunde" } },
    kompliment: { label: "Ein Kompliment machen", reply: pick(["Oh, danke! Das ist lieb von dir.", "Das hat heute noch niemand gesagt – danke!", "Na, du weißt, wie man jemandem den Tag versüßt."]), eff: { contact: { rel: 7, flirt: romantic ? 5 : 0 }, me: { psyche: 1 }, life: "freunde" } },
    weg: { label: "Nach dem Weg fragen", reply: `${zuOrt(target.name)} ${target.name.replace(/ Kesselbach$/, "")}? ${pick(["Immer geradeaus und an der Ampel links.", "Zwei Straßen weiter, gegenüber vom Park.", "Folgen Sie einfach der Hauptstraße – nicht zu verfehlen!"])}`, eff: { contact: { rel: 2 }, me: {} } },
    politik: { label: "Über Politik diskutieren", reply: pick(topic.id === "steuern" ? ["Die Steuern sind zu hoch, Punkt.", "Wer viel hat, soll auch mehr geben."] : ["Die da oben interessieren sich nicht für uns.", "Ich finde, das Bürgergeld muss gerechter werden.", "Mehr Busse und Radwege – dann wähle ich jeden!"]), eff: { contact: { rel: (c.seed % 3) - 1 >= 0 ? 4 : -4 }, me: { beliebtheit: p.rank >= 4 ? 0.6 : 0.1, netzwerk: 0.3 } } },
    zuhoeren: { label: "Fragen, was sie/ihn bewegt", reply: topic.say, eff: { contact: { rel: 5 }, me: { beliebtheit: p.rank >= 4 ? 0.8 : 0.2 }, life: "freunde" } },
  };
  // Kinder diskutieren keine Steuerpolitik; Erwachsene erzählen Kindern nichts von Mietsorgen
  if (kidMe || kidNpc) delete O.politik;
  if (kidNpc) O.zuhoeren.reply = pick(["Ich wünsche mir einen größeren Spielplatz – mit Seilbahn!", "Unsere Schule braucht echt neue Toiletten.", "Im Sommer sollen mehr Busse zum Freibad fahren!", "Ich will, dass es im Park mehr Mülleimer gibt. Überall liegt Müll."]);
  else if (kidMe) O.zuhoeren.reply = pick(["Ach, Erwachsenen-Kram: Arbeit, Miete, Termine … Genieß du mal deine Kindheit!", "Mein Bus kam heute zu spät. Aber jetzt erzähl du: Wie war's in der Schule?"]);
  if (romantic) O.flirt = { label: "Flirten", reply: ct.flirt >= 20 || Math.random() < 0.45 + (p.beliebtheit || 0) / 300 ? pick(["(lacht) Du bist ja charmant …", "Hör auf, ich werde ja rot!", "Wollen wir mal einen Kaffee trinken gehen?"]) : pick(["Äh … ich muss dann auch weiter.", "Netter Versuch."]), eff: { contact: { rel: 3, flirt: 12 }, me: { psyche: 1 } } };
  if (!kidMe && p.money >= 15) O.geschenk = { label: "Kleines Geschenk machen (Blumen, 15 €)", reply: pick(["Für mich? Wie aufmerksam!", "Die sind wunderschön, danke!"]), eff: { contact: { rel: 10, flirt: romantic ? 6 : 0 }, me: { geld: -15 }, life: "freunde" } };
  if (romantic && ct.flirt >= 35 && ct.rel >= 25) O.date = { label: "Zu einem Date einladen", reply: "Sehr gern! Wohin gehen wir?", eff: { contact: { rel: 2 } }, next: "date" };
  const okPartner = ct.flirt >= 60 && ct.rel >= 50;
  if (romantic && okPartner) O.partner = Math.random() < 0.55 + ct.flirt / 250 ? { label: "Fragen, ob ihr zusammen sein wollt", reply: "Ja! Ich hab gehofft, dass du das fragst.", eff: { partner: true, me: { psyche: 10, stress: -6 } }, next: "ende_paar" } : { label: "Fragen, ob ihr zusammen sein wollt", reply: "Ich mag dich wirklich … aber ich brauche noch etwas Zeit.", eff: { contact: { flirt: -8 } }, next: "ende_neutral" };
  const keys = Object.keys(O);
  const nodes = { ...base, thema: base.start };
  const opt = (k, next) => ({ ...O[k], next: O[k].next || next });
  nodes.start = { say: ct.rel >= 20 ? `Hey, schön ${du === "du" ? "dich" : "Sie"} zu sehen!` : kidNpc ? "Hallo! Wer bist du denn?" : c.alter >= 66 ? (kidMe ? "Na, hallo, junger Mensch! Was kann ich für dich tun?" : "Guten Tag, junger Mensch. Was kann ich für Sie tun?") : "Hallo! Kennen wir uns?", options: keys.map((k) => opt(k, "nach_" + k)) };
  for (const k of keys) nodes["nach_" + k] = { say: pick(["Noch etwas?", "Und sonst so?", "Was gibt's noch?"]), options: [...keys.filter((x) => x !== k && x !== "partner").map((x) => opt(x, x === "date" ? "date" : "ende_gut")), { label: "Tschüss, bis bald!", reply: "Tschüss!", next: "ende_neutral" }] };
  nodes.date = { say: "Ich hätte Zeit. Café, Restaurant, Park oder Kino?", options: Object.entries(DATE_SPOTS).filter(([, d]) => d.geld <= Math.max(0, p.money)).map(([k, d]) => ({ label: `${d.name}${d.geld ? ` (${d.geld} €)` : ""}`, reply: pick(d.say), eff: { date: k }, next: "ende_date" })).concat([{ label: "Doch lieber ein andermal", reply: "Schade. Melde dich!", next: "ende_neutral" }]) };
  nodes.ende_date = { say: "Das war richtig schön. Bis bald!", end: true, mood: 1 };
  nodes.ende_paar = { say: "Ich freu mich so! Wir sehen uns ganz bald.", end: true, mood: 1 };
  nodes.ende_neutral = { say: "Bis dann!", end: true, mood: 0 };
  // Begegnung merken (für Kontakte im Handy)
  nodes.start.meet = c;
  return nodes;
}

export function talkKey(who) {
  return who.kind === "bot" ? "talk_" + who.id : "talk_c" + who.i;
}
export function canTalk(g, who) {
  if (who.kind === "story") return true;
  if (g.today[talkKey(who)]) return "Mit dieser Person hast du heute schon gesprochen.";
  if (g.player.energie < 4) return "Zu müde zum Reden.";
  return true;
}
// Wirkung einer gewählten Antwort
export function talkApply(g, who, eff) {
  const p = g.player;
  const out = [];
  if (!eff) return out;
  if (eff.me) fx(p, eff.me, out, g);
  if (who.kind === "bot") {
    const b = person(g, who.id);
    if (b) {
      if (eff.rel) b.relation = clamp((b.relation || 0) + eff.rel, -100, 100);
      if (eff.ally) b.ally = true;
    }
  }
  if (eff.poll && p.party) g.nation.polls[p.party] = clamp(g.nation.polls[p.party] + eff.poll, 1, 60);
  // Passanten: Kontakt anlegen/pflegen, Dates, Beziehung
  if (who.kind === "buerger") {
    const prof = citizenProfile(who.i);
    const ct = meet(g, prof);
    if (eff.contact) {
      ct.rel = clamp(ct.rel + (eff.contact.rel || 0), -100, 100);
      ct.flirt = clamp(ct.flirt + (eff.contact.flirt || 0), 0, 100);
    }
    ct.lastDay = g.day;
    if (eff.date) {
      const d = DATE_SPOTS[eff.date];
      fx(p, { geld: -d.geld, energie: -d.energie, hunger: d.hunger || 0, stress: -5, psyche: 4 }, out, g);
      ct.rel = clamp(ct.rel + d.rel, -100, 100);
      ct.flirt = clamp(ct.flirt + d.flirt, 0, 100);
      ct.dates = (ct.dates || 0) + 1;
      lifeMark(g, "beziehung");
    }
    if (eff.partner && !p.partner) {
      ct.partner = true;
      p.partner = { name: ct.name, alter: ct.alter, gender: ct.gender, job: D.PARTNER_JOBS[(prof.seed >>> 3) % D.PARTNER_JOBS.length].id, level: 55, days: 0, cid: ct.cid };
      lifeMark(g, "beziehung");
      log(g, "leben", `Ihr seid jetzt ein Paar: ${ct.name}.`, "good");
    }
  }
  if (eff.life) lifeMark(g, eff.life);
  if (eff.promise) (p.flags.promises ||= []).push({ topic: eff.promise, day: g.day });
  return out;
}
export function talkEnd(g, who, script, moodSum) {
  const p = g.player;
  // Hauptauftrag: das Gespräch ist ein Schritt der Geschichte (kein Tageslimit, keine Müdigkeit)
  if (who.kind === "story") return storyAdvance(g, who.mid);
  g.today[talkKey(who)] = true;
  fx(p, { energie: -4 }, null, g);
  lifeMark(g, "freunde");
  p.flags.talks = (p.flags.talks || 0) + 1;
  log(g, "mitspieler", `Gespräch mit ${script.name}: ${moodSum > 0 ? "lief gut" : moodSum < 0 ? "lief schlecht" : "neutral"}.`, moodSum > 0 ? "good" : moodSum < 0 ? "bad" : "neutral");
}
