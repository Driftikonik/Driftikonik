// =====================================================================
//  Präsidenten-Simulator · Spieldaten
//  Spieleentwickler: Niyadim
// =====================================================================

export const DEVELOPER = "Niyadim";
export const GAME_TITLE = "Präsidenten-Simulator";
export const VERSION = "1.9.0";
// Wie beim Bundespräsidenten (Art. 54 GG): Präsident/in erst ab 40 Jahren
export const PRAESIDENT_MIN_ALTER = 40;

// ---------------------------------------------------------------------
// Ränge
// ---------------------------------------------------------------------
export const RANKS = [
  { id: 0, name: "Arbeitsloser Bürger", short: "Arbeitslos", gehalt: 0, macht: 0, portal: "Bürgerportal", amt: "Jobcenter", tier: 0, desc: "Ohne Job, ohne Einfluss. Zuerst muss der Alltag gesichert werden: Bürgergeld, Essen, Miete." },
  { id: 1, name: "Minijobber", short: "Minijob", gehalt: 603, macht: 1, portal: "Bürgerportal", amt: "Schichtplan", tier: 0, desc: "Fester Minijob im Getränkemarkt Kessel-Quelle. Drei Schichten à 3 Stunden pro Woche, 603 € im Monat." },
  { id: 2, name: "Praktikant", short: "Praktikum", gehalt: 1150, macht: 4, portal: "Rathaus-Intranet", amt: "Praktikum", tier: 1, desc: "Praktikum im Rathaus Kesselbach (Teilzeit, 18 Stunden pro Woche). Aufgaben der Büroleitung erledigen, erste Kontakte knüpfen." },
  { id: 3, name: "Sachbearbeiter", short: "Sachbearb.", gehalt: 3450, macht: 8, portal: "Dienstportal Jobcenter", amt: "Aktenstapel", tier: 1, desc: "Festanstellung (Entgeltgruppe 8) im Jobcenter Kesselbach. Du entscheidest jetzt selbst über Anträge." },
  { id: 4, name: "Stadtrat", short: "Stadtrat", gehalt: 4100, macht: 15, portal: "Ratsinformationssystem", amt: "Stadtrat", tier: 2, desc: "Gewähltes Ratsmitglied. Tagesordnung, Abstimmungen, Anträge, Bürgersprechstunde." },
  { id: 5, name: "Bürgermeister", short: "Bürgermstr.", gehalt: 8200, macht: 30, portal: "Rathaus-Cockpit", amt: "Rathaus", tier: 2, desc: "Chef der Stadtverwaltung. Stadtkasse, Großprojekte, Hebesatz, lokale Krisen." },
  { id: 6, name: "Abgeordneter", short: "Abgeordn.", gehalt: 11800, macht: 45, portal: "Parlaments-Intranet", amt: "Plenum", tier: 3, desc: "Mitglied des Bundestags. Abstimmungen, Reden, Ausschüsse, Kleine Anfragen." },
  { id: 7, name: "Minister", short: "Minister", gehalt: 17900, macht: 65, portal: "Ministerium", amt: "Ministerium", tier: 3, desc: "Leitung eines Bundesministeriums. Eigene Gesetzentwürfe, Talkshows, Kabinett." },
  { id: 8, name: "Bundeskanzler", short: "Kanzler", gehalt: 24000, macht: 85, portal: "Kanzleramt", amt: "Kanzleramt", tier: 4, desc: "Regierungschef. Haushalt, Steuern, Bürgergeld-Satz, Kabinett, Koalition." },
  { id: 9, name: "Präsident", short: "Präsident", gehalt: 29500, macht: 100, portal: "Präsidialamt", amt: "Präsidialamt", tier: 4, desc: "Staatsoberhaupt mit Oberbefehl. Dekrete, Veto, Notstand, Militär, Begnadigungen." },
];

// Weibliche Amtsbezeichnungen: Vorher hieß auch eine Spielerin „Arbeitsloser Bürger“, „Abgeordneter“
// oder „Bundeskanzler“. Berufe (jobs.js) waren schon gegendert, die zehn Karrierestufen nicht.
export const RANK_NAMES_W = ["Arbeitslose Bürgerin", "Minijobberin", "Praktikantin", "Sachbearbeiterin", "Stadträtin", "Bürgermeisterin", "Abgeordnete", "Ministerin", "Bundeskanzlerin", "Präsidentin"];
export const rankName = (rank, gender) => (gender === "w" ? RANK_NAMES_W[rank] : RANKS[rank].name);
export const RANK_SHORT_W = ["Arbeitslos", "Minijob", "Praktikum", "Sachbearb.", "Stadträtin", "Bürgermstr.", "Abgeordn.", "Ministerin", "Kanzlerin", "Präsidentin"];
export const rankShort = (rank, gender) => (gender === "w" ? RANK_SHORT_W[rank] : RANKS[rank].short);

export const RANK_STRESS = [0.5, 0.8, 1.1, 1.4, 1.8, 2.6, 3.0, 3.5, 4.2, 4.6];
export const EXP_PER_DAY = [0, 0.2, 0.6, 0.9, 1.2, 1.8, 2.1, 2.5, 3, 3.2];
export const LIVING = [3, 3.5, 4, 6, 8, 14, 22, 35, 55, 75]; // sonstige Lebenshaltung pro Tag (Hygiene, Kleidung, Fahrten)
export const DISPO = [800, 1000, 1500, 3000, 4000, 10000, 15000, 25000, 40000, 60000];

// Voraussetzungen für den jeweiligen Rang (vor Schwierigkeitsfaktor)
export const REQS = {
  1: { gesundheit: 25 },
  2: { bildung: 20, gesundheit: 30 },
  3: { daysInRank: 7, bildung: 32, erfahrung: 10, ansehen: 15, quals: ["verwaltung"] },
  4: { party: true, daysInRank: 7, netzwerk: 25, ansehen: 22, erfahrung: 20 },
  5: { daysInRank: 10, beliebtheit: 38, ansehen: 36, netzwerk: 32, erfahrung: 45 },
  6: { daysInRank: 10, beliebtheit: 44, ansehen: 44, netzwerk: 40, erfahrung: 70, quals: ["politik"] },
  7: { daysInRank: 10, ansehen: 55, netzwerk: 50, erfahrung: 95, loyalitaet: 45, qualAny: ["vwl", "rhetorik"] },
  8: { daysInRank: 10, ansehen: 62, beliebtheit: 50, netzwerk: 60, erfahrung: 130 },
  9: { daysInRank: 14, beliebtheit: 55, ansehen: 66, erfahrung: 170, quals: ["rhetorik", "krise"] },
};

export const HOW_TO_RANK = {
  1: "Minijob-Vertrag finden (Jobcenter-Bereich: „Minijob suchen“).",
  2: "Bewerbung für ein Praktikum schreiben und auf die Zusage warten.",
  3: "Auf die Stellenausschreibung im Jobcenter bewerben und das Auswahlgespräch bestehen.",
  4: "Einer Partei beitreten und bei der nächsten Kommunalwahl für den Stadtrat kandidieren.",
  5: "Bei der Kommunalwahl gegen das amtierende Stadtoberhaupt antreten.",
  6: "Bei der Bundestagswahl im Wahlkreis 147 Kesselbach kandidieren.",
  7: "Bei der Kanzlerin bzw. dem Kanzler um ein freies Ministerium werben.",
  8: "Nach einer Bundestagswahl zur Kanzlerwahl antreten oder ein Misstrauensvotum anstoßen.",
  9: "Bei der Präsidentenwahl kandidieren. Wiederwahl = Sieg.",
};

export const STAT_LABEL = {
  geld: "Geld", energie: "Energie", gesundheit: "Gesundheit", stress: "Stress", psyche: "Psyche", hunger: "Sättigung",
  ansehen: "Ansehen", beliebtheit: "Beliebtheit", netzwerk: "Netzwerk", bildung: "Bildung", erfahrung: "Erfahrung",
  loyalitaet: "Parteiloyalität", schufa: "Schufa", familie: "Familie", korruption: "Korruption", verdacht: "Verdacht",
  karma: "Karma", schwarzgeld: "Schwarzgeld", sucht: "Abhängigkeit", daysInRank: "Tage im Rang", party: "Parteimitglied",
  vorrat: "Vorrat", followers: "Follower",
};
export const BAD_UP = ["stress", "korruption", "verdacht", "sucht"];
export const HIDDEN_KEYS = ["korruption", "verdacht", "karma", "schwarzgeld", "sucht"];

// ---------------------------------------------------------------------
// Charaktererstellung
// ---------------------------------------------------------------------
export const BACKGROUNDS = {
  strasse: {
    name: "Ganz unten",
    desc: "Jobverlust, Trennung, dann die Notunterkunft am Hafenweg. Nichts mehr zu verlieren.",
    perk: "Volksnah: Beliebtheit steigt 40 % schneller",
    malus: "Kaum Geld, angeschlagene Gesundheit",
    stats: { money: 45, health: 58, stress: 62, psyche: 42, ansehen: 5, beliebtheit: 30, netzwerk: 6, bildung: 15, schufa: 62, familie: 25 },
    housing: "notunterkunft", familienstand: "geschieden", quals: [], vorrat: 1,
  },
  student: {
    name: "Abgebrochenes Studium",
    desc: "Sechs Semester Politikwissenschaft, dann war das Geld weg. Klug, belesen, pleite.",
    perk: "Hohe Bildung, WG-Zimmer",
    malus: "Wenig Geld, hoher Stress",
    stats: { money: 340, health: 76, stress: 46, psyche: 58, ansehen: 12, beliebtheit: 14, netzwerk: 18, bildung: 34, schufa: 88, familie: 60 },
    housing: "wg", familienstand: "ledig", quals: [], vorrat: 4,
  },
  handwerk: {
    name: "Vom Bau",
    desc: "Zwölf Jahre Trockenbau, dann der Bandscheibenvorfall. Kräftig, direkt, kennt jeden im Viertel.",
    perk: "Erspartes, Staplerschein, eigene Wohnung",
    malus: "Niedrige Bildung, Rücken macht Probleme",
    stats: { money: 950, health: 64, stress: 30, psyche: 64, ansehen: 20, beliebtheit: 24, netzwerk: 12, bildung: 12, schufa: 92, familie: 70 },
    housing: "einzimmer", familienstand: "ledig", quals: ["stapler"], vorrat: 6,
  },
  gruender: {
    name: "Gescheitertes Start-up",
    desc: "„Brötchen-as-a-Service“ ist pleite. Gute Kontakte, aber das Konto steht tief im Dispo.",
    perk: "Großes Netzwerk, gute Bildung",
    malus: "1.800 € im Minus, Schufa angekratzt, wieder bei den Eltern",
    stats: { money: -1800, health: 72, stress: 55, psyche: 50, ansehen: 18, beliebtheit: 10, netzwerk: 36, bildung: 28, schufa: 54, familie: 48 },
    housing: "eltern", familienstand: "ledig", quals: [], vorrat: 3,
  },
  eltern: {
    name: "Alleinerziehend",
    desc: "Mit Tochter Mia (6) in einer kleinen Wohnung. Organisationstalent aus purer Notwendigkeit.",
    perk: "Mehrbedarf beim Bürgergeld, Kindergeld, sympathisch",
    malus: "Jeden Tag weniger Energie",
    stats: { money: 280, health: 70, stress: 58, psyche: 55, ansehen: 16, beliebtheit: 26, netzwerk: 14, bildung: 22, schufa: 84, familie: 66 },
    housing: "einzimmer", familienstand: "ledig", quals: [], kinder: 1, vorrat: 5,
  },
  beruf: {
    name: "Mitten im Berufsleben",
    desc: "Abschluss in der Tasche, eigene Wohnung, ein bisschen Erspartes. Jetzt zählt die Karriere.",
    perk: "Passende Berufe sofort freigeschaltet, solides Startkapital",
    malus: "Höhere Fixkosten, wenig Freizeit",
    stats: { money: 3200, health: 72, stress: 48, psyche: 60, ansehen: 22, beliebtheit: 20, netzwerk: 22, bildung: 55, schufa: 90, familie: 58 },
    housing: "zweizimmer", familienstand: "ledig", quals: [], vorrat: 6,
  },
  kind: {
    name: "Kindheit bei den Eltern",
    desc: "Kinderzimmer, Pausenbrot und die ganze Welt noch vor dir.",
    perk: "Gesund, sorglos, Eltern zahlen alles",
    malus: "Kein eigenes Geld, viele Dinge erst ab 18",
    stats: { money: 0, health: 88, stress: 12, psyche: 78, ansehen: 0, beliebtheit: 20, netzwerk: 4, bildung: 2, schufa: 100, familie: 85 },
    housing: "eltern", familienstand: "ledig", quals: [], vorrat: 8,
  },
  zugezogen: {
    name: "Zugezogen, Abschluss nicht anerkannt",
    desc: "Eingebürgert, Ingenieursdiplom aus dem Ausland. Bis zur Anerkennung zählt es hier nichts.",
    perk: "Sehr hohe Bildung nach der Anerkennung (Quest)",
    malus: "Anerkennungsverfahren nötig, kleines Netzwerk",
    stats: { money: 520, health: 78, stress: 44, psyche: 56, ansehen: 10, beliebtheit: 16, netzwerk: 8, bildung: 18, schufa: 80, familie: 52 },
    housing: "wg", familienstand: "verheiratet", quals: [], vorrat: 4, anerkennung: true,
  },
};

export const DIFFS = {
  leicht: { name: "Leicht", desc: "Mehr Startgeld, milde Behörden, seltener Pech.", moneyAdd: 600, moneyMul: 1, req: 0.85, gain: 1.3, bad: 0.6, bureau: 0.6, hunger: 0.85 },
  normal: { name: "Normal", desc: "Ausgewogen. So ist das Spiel gedacht.", moneyAdd: 0, moneyMul: 1, req: 1, gain: 1, bad: 1, bureau: 1, hunger: 1 },
  schwer: { name: "Schwer", desc: "Halbes Startgeld, strengere Anforderungen, mehr Krisen.", moneyAdd: 0, moneyMul: 0.5, req: 1.12, gain: 0.85, bad: 1.35, bureau: 1.3, hunger: 1.1 },
  real: { name: "Realistisch", desc: "Deutsche Bürokratie in voller Härte: mehr Nachforderungen, längere Wartezeiten, strenge Sanktionen.", moneyAdd: 0, moneyMul: 0.6, req: 1.15, gain: 0.8, bad: 1.5, bureau: 1.8, hunger: 1.2 },
};

export const STREETS = ["Lindenstraße", "Am Kesselbach", "Gartenweg", "Bahnhofstraße", "Mühlengasse", "Talstraße", "Schillerstraße", "Birkenallee", "Uferpromenade", "Kirchplatz"];
export const PLZ = "54329";
export const ORT = "Kesselbach";

// ---------------------------------------------------------------------
// Wohnen & Immobilien
// ---------------------------------------------------------------------
export const HOUSING = {
  notunterkunft: { name: "Notunterkunft Hafenweg", kalt: 0, nk: 0, wohnart: "notunterkunft", m2: 9, regen: 58, stressDay: 2, healthDay: -0.8, schufa: 0, desc: "Mehrbettzimmer, Gemeinschaftsdusche, Nachtruhe ab 22 Uhr.", adresse: "Hafenweg 3" },
  eltern: { name: "Kinderzimmer bei den Eltern", kalt: 0, nk: 0, kostgeld: 150, wohnart: "eltern", m2: 12, regen: 78, stressDay: 1, schufa: 0, desc: "Kostgeld 150 €, die Eltern fragen täglich nach Bewerbungen." },
  wg: { name: "WG-Zimmer, 14 m²", kalt: 340, nk: 95, wohnart: "untermiete", m2: 14, regen: 77, stressDay: 0, schufa: 40, desc: "Drei Mitbewohner, ein Putzplan, den niemand einhält." },
  einzimmer: { name: "1-Zimmer-Apartment, 32 m²", kalt: 520, nk: 150, wohnart: "miete", m2: 32, regen: 85, stressDay: 0, schufa: 55, desc: "Pantryküche, Balkon zur Hauptstraße." },
  zweizimmer: { name: "2-Zimmer-Wohnung, 54 m²", kalt: 720, nk: 190, wohnart: "miete", m2: 54, regen: 89, stressDay: -0.5, schufa: 65, desc: "Ruhige Seitenstraße, Einbauküche, Kellerabteil." },
  altbau: { name: "3-Zimmer-Altbau, 78 m²", kalt: 1040, nk: 260, wohnart: "miete", m2: 78, regen: 92, stressDay: -1, schufa: 75, desc: "Stuck, Dielen, 3,40 m Deckenhöhe. Repräsentativ." },
  penthouse: { name: "Penthouse mit Dachterrasse, 140 m²", kalt: 2950, nk: 480, wohnart: "miete", m2: 140, regen: 100, stressDay: -2, schufa: 85, desc: "Blick über den Kesselsee, Concierge, Tiefgarage." },
  etw: { name: "Eigentumswohnung, 95 m²", price: 340000, hausgeld: 320, wohnart: "eigentum", m2: 95, regen: 95, stressDay: -1.5, buy: true, desc: "Neubau, Fußbodenheizung, eigene vier Wände." },
  villa: { name: "Villa am Kesselsee, 260 m²", price: 1650000, hausgeld: 1100, wohnart: "eigentum", m2: 260, regen: 100, stressDay: -3, buy: true, desc: "Bootssteg, Weinkeller, Einliegerwohnung für Personal." },
  sanierung: { name: "Sanierungsobjekt Lindenweg 7, 88 m²", price: 29900, hausgeld: 60, wohnart: "eigentum", m2: 88, regen: 62, stressDay: 1.5, buy: true, renovate: true, desc: "Bruchbude mit Potenzial: Elektrik, Heizung, Wände und Boden müssen neu. Selbst machen oder Handwerker holen." },
  eigenheim: { name: "Eigenheim Lindenweg 7 (saniert), 88 m²", price: 92000, hausgeld: 140, wohnart: "eigentum", m2: 88, regen: 97, stressDay: -2, buy: true, noShop: true, desc: "Selbst saniert: neue Elektrik, warme Heizung, frische Wände, Eichendielen." },
};
export const RENT_ORDER = ["notunterkunft", "eltern", "wg", "einzimmer", "zweizimmer", "altbau", "penthouse", "sanierung", "etw", "villa"];

export const WOHNART_LABEL = {
  miete: "Mietwohnung (Hauptmieter)",
  untermiete: "WG-Zimmer / Untermiete",
  eltern: "Bei Eltern oder Angehörigen",
  notunterkunft: "Notunterkunft / ohne Wohnung",
  eigentum: "Selbst genutztes Eigentum",
};

export const INVEST_PROPS = {
  stellplatz: { name: "Tiefgaragen-Stellplatz", price: 28000, miete: 95, desc: "Stellplatz in der Innenstadt, sofort vermietet." },
  mikro: { name: "Mikroapartment (Kapitalanlage)", price: 165000, miete: 640, desc: "22 m² möbliert, Studierende als Mieter." },
  mfh: { name: "Mehrfamilienhaus Talstraße", price: 1250000, miete: 5600, desc: "Sechs Einheiten, Baujahr 1962, Sanierungsstau." },
  gewerbe: { name: "Gewerbehalle Nord", price: 2400000, miete: 11800, desc: "Logistikhalle mit langfristigem Mieter." },
};

// ---------------------------------------------------------------------
// Essen
// ---------------------------------------------------------------------
export const FOOD = {
  einkauf: { minAge: 10, name: "Wocheneinkauf beim Discounter", geld: 38, energie: 12, vorrat: 10, desc: "Nudeln, Reis, Gemüse, Eier, Brot. 10 Mahlzeiten Vorrat." },
  bioeinkauf: { minAge: 10, name: "Einkauf im Biomarkt", geld: 85, energie: 12, vorrat: 10, gesundheit: 3, desc: "Teurer, aber besser: 10 Mahlzeiten, etwas mehr Gesundheit." },
  kochen: { minAge: 8, name: "Mahlzeit kochen", geld: 0, energie: 8, hunger: 45, gesundheit: 0.6, needVorrat: 1, desc: "Eine Mahlzeit aus dem Vorrat. Günstig und gesund." },
  imbiss: { minAge: 6, name: "Imbiss (Döner, Currywurst)", geld: 7.5, energie: 2, hunger: 40, gesundheit: -0.4, stress: -1, desc: "Schnell, fettig, lecker." },
  liefer: { minAge: 14, name: "Lieferdienst bestellen", geld: 22, energie: 0, hunger: 50, stress: -2, desc: "Keine Energie nötig, aber teuer." },
  restaurant: { minAge: 12, name: "Restaurant „Zum Kesselwirt“", geld: 36, energie: 6, hunger: 60, stress: -6, psyche: 2, desc: "Schnitzel, Bier, Gespräche am Nebentisch." },
  kantine: { name: "Kantine", geld: 4.5, energie: 3, hunger: 45, minRank: 2, weekday: true, desc: "Tagesgericht der Verwaltungskantine." },
  tafel: { minAge: 18, name: "Tafel Kesselbach", geld: 2, energie: 15, vorrat: 7, stress: 2, maxRank: 1, tafel: true, desc: "Lebensmittelausgabe dienstags und freitags gegen 2 € Spende." },
  catering: { name: "Catering im Amt", geld: 0, energie: 0, hunger: 60, minRank: 6, desc: "Die Fahrbereitschaft bringt Essen ins Büro." },
};

// ---------------------------------------------------------------------
// Arbeit
// ---------------------------------------------------------------------
export const MINIJOBS = {
  zeitung: { name: "Zeitungen austragen", energie: 22, lohn: 35, eff: { gesundheit: 1, stress: 2 }, desc: "2,5 Stunden ab 4:30 Uhr durch die Siedlung." },
  kellnern: { name: "Kellnern im „Goldenen Hirsch“", energie: 38, lohn: 70, tip: [5, 35], eff: { stress: 5 }, desc: "Fünf Stunden Spätschicht, dazu Trinkgeld." },
  lager: { name: "Lagerhilfe bei LogiTrans", energie: 48, lohn: 75, eff: { gesundheit: -3, stress: 4 }, staplerBonus: 25, desc: "Fünf Stunden: Kartons, Paletten, Kommissionierung." },
  liefern: { name: "Essen ausliefern (Fahrrad)", energie: 40, lohn: 56, tip: [3, 20], eff: { gesundheit: 1, stress: 3 }, risk: 0.05, desc: "Vier Stunden, bei jedem Wetter. Unfallrisiko." },
  nachhilfe: { name: "Nachhilfe geben", energie: 25, lohn: 45, minBildung: 30, eff: { stress: 2, ansehen: 1 }, desc: "Zwei Stunden Mathe und Deutsch für die 8. Klasse." },
  schwarz: { name: "Bar auf die Hand (Umzugshilfe)", energie: 50, lohn: 110, schwarz: true, eff: { stress: 3, karma: -2, verdacht: 5 }, desc: "Kein Vertrag, keine Fragen, keine Abrechnung." },
  flaschen: { name: "Pfandflaschen sammeln", energie: 18, lohn: [3, 11], frei: true, eff: { ansehen: -1, stress: 1 }, desc: "Bahnhof, Park, Mülleimer an der Bushaltestelle." },
};

export const BEWERBUNG_ZIELE = [
  "das Rathaus Kesselbach (Büro des Stadtoberhaupts)",
  "die Kreisgeschäftsstelle der Sozialen Union",
  "das Wahlkreisbüro des Abgeordneten Rehm",
  "das Ordnungsamt der Stadt Kesselbach",
  "die Geschäftsstelle der Volkspartei der Mitte",
  "die Pressestelle der Stadtwerke",
];

export const PRAKTIKUM_TASKS = [
  { t: "Sitzungsvorlagen kopieren und verteilen", e: 15, x: 1.5, a: 0.5, n: 0 },
  { t: "Bürgeranfragen im Postfach beantworten", e: 25, x: 2.5, a: 1, n: 0 },
  { t: "Protokoll der Amtsleiterrunde schreiben", e: 30, x: 3.5, a: 1, n: 1 },
  { t: "Pressespiegel zusammenstellen", e: 20, x: 2, a: 0.5, n: 1 },
  { t: "Empfang für die Partnerstadt vorbereiten", e: 30, x: 2, a: 1, n: 3 },
  { t: "Statistik zur Kita-Bedarfsplanung auswerten", e: 35, x: 4, a: 1.5, n: 0 },
  { t: "Social-Media-Post für die Stadt entwerfen", e: 18, x: 1.5, a: 0.5, n: 1 },
  { t: "Akten ins Archiv im Keller bringen", e: 22, x: 1, a: 0.3, n: 0 },
  { t: "Kaffee für die Fraktionssitzung kochen", e: 8, x: 0.5, a: 0.2, n: 2 },
  { t: "Bürgerbefragung zum Radwegenetz auswerten", e: 28, x: 3, a: 1, n: 1 },
];

export const AUSWAHL_FRAGEN = [
  { q: "Wie lange ist die Frist für einen Widerspruch gegen einen Bescheid?", o: ["Zwei Wochen", "Ein Monat nach Bekanntgabe", "Drei Monate"], a: 1 },
  { q: "Was prüfen Sie zuerst bei einem Bürgergeld-Hauptantrag?", o: ["Die Unterschrift und die Vollständigkeit", "Die Höhe der Miete", "Den Familienstand der Eltern"], a: 0 },
  { q: "Ein Antrag ist unvollständig. Was tun Sie?", o: ["Sofort ablehnen", "Mitwirkungsaufforderung mit Frist senden", "Liegen lassen, bis sich die Person meldet"], a: 1 },
  { q: "Was bedeutet „Karenzzeit“ beim Bürgergeld?", o: ["Wartezeit bis zur ersten Zahlung", "Schonfrist, in der Vermögen bis zu einer Grenze geschützt ist", "Sperrzeit nach einer Kündigung"], a: 1 },
  { q: "Wie viel Minijob-Verdienst bleibt beim Bürgergeld komplett anrechnungsfrei?", o: ["100 €", "250 €", "603 €"], a: 0 },
  { q: "Eine Person versäumt einen Termin, legt aber eine Krankschreibung vor. Folge?", o: ["10 % Minderung", "Keine Minderung, wichtiger Grund liegt vor", "Leistungen werden eingestellt"], a: 1 },
  { q: "Welche Angabe gehört in die Anlage KdU?", o: ["Kosten der Unterkunft und Heizung", "Kindergeld", "Vermögen im Ausland"], a: 0 },
  { q: "Bürgerin ruft wütend an. Bester erster Schritt?", o: ["Auflegen", "Zuhören, Aktenzeichen erfragen, Lösung anbieten", "An die Vorgesetzte verweisen"], a: 1 },
];

// ---------------------------------------------------------------------
// Bildung
// ---------------------------------------------------------------------
export const COURSES = {
  bewerbung: { name: "Bewerbungstraining", termine: 3, kosten: 120, bildung: 5, gutschein: true, desc: "Anschreiben, Lebenslauf, Vorstellungsgespräch. Deutlich mehr Zusagen." },
  stapler: { name: "Staplerschein", termine: 2, kosten: 180, bildung: 2, gutschein: true, minAge: 18, desc: "Gabelstapler-Fahrausweis. Lagerjobs zahlen danach mehr." },
  erstehilfe: { name: "Erste-Hilfe-Kurs", termine: 1, kosten: 45, bildung: 1, desc: "Neun Unterrichtseinheiten, danach ein gutes Gewissen." },
  anerkennung: { name: "Anerkennung des ausländischen Abschlusses", termine: 4, kosten: 200, bildung: 28, gutschein: true, only: "anerkennung", desc: "Zeugnisbewertung, Übersetzungen, Anpassungslehrgang. Danach zählt dein Diplom." },
  verwaltung: { name: "Verwaltungsfachkurs", termine: 6, kosten: 480, bildung: 12, gutschein: true, desc: "Verwaltungsverfahren, Sozialrecht, Haushalt. Pflicht für den Sachbearbeiter-Job." },
  rhetorik: { name: "Rhetorik- und Medientraining", termine: 4, kosten: 650, bildung: 6, ansehen: 4, desc: "Kamerasicher auftreten, Interviews führen, Angriffe parieren." },
  politik: { name: "Zertifikat Politikmanagement", termine: 8, kosten: 1900, bildung: 15, desc: "Kampagnen, Koalitionen, Gesetzgebung. Pflicht für den Bundestag." },
  vwl: { name: "Volkswirtschaft kompakt", termine: 6, kosten: 1200, bildung: 12, desc: "Haushalt, Steuern, Konjunktur. Gesetze kommen leichter durchs Parlament." },
  krise: { name: "Krisenmanagement für Führungskräfte", termine: 5, kosten: 2800, bildung: 8, desc: "Lagebild, Stab, Kommunikation. Pflicht für das Präsidentenamt." },
  diplomatie: { name: "Diplomatie und Völkerrecht", termine: 5, kosten: 2400, bildung: 10, ansehen: 3, desc: "Staatsbesuche und internationale Krisen gelingen besser." },
};

// ---------------------------------------------------------------------
// Freizeit & Hobbys
// ---------------------------------------------------------------------
export const HOBBIES = {
  fussball: { minAge: 4, name: "Fußball beim SV Kesselbach 09", energie: 30, geld: 0, beitrag: 12, eff: { gesundheit: 3, stress: -6, netzwerk: 1.2, beliebtheit: 0.4 }, passiv: "Netzwerk und Beliebtheit", desc: "Kreisliga B, Training dienstags." },
  laufen: { minAge: 12, name: "Marathon-Training", energie: 32, geld: 0, eff: { gesundheit: 4, stress: -7, psyche: 2 }, passiv: "Gesundheit", desc: "Vom ersten Kilometer bis zum Kesselsee-Marathon." },
  gitarre: { minAge: 6, name: "Gitarre spielen", energie: 12, geld: 0, eff: { stress: -6, psyche: 3 }, passiv: "Psyche", desc: "Lagerfeuerakkorde, später Fingerstyle." },
  schach: { minAge: 6, name: "Schachverein", energie: 15, geld: 0, beitrag: 6, eff: { bildung: 0.6, stress: -3, netzwerk: 0.4 }, passiv: "Bildung", desc: "Dienstagabend im Vereinsheim." },
  garten: { minAge: 18, name: "Schrebergarten", energie: 22, geld: 0, beitrag: 25, eff: { stress: -7, psyche: 3, vorrat: 1 }, passiv: "Vorrat und Psyche", desc: "Parzelle 47, Tomaten, Gartenzwerg-Verbot." },
  angeln: { minAge: 10, name: "Angeln am Kesselsee", energie: 14, geld: 3, eff: { stress: -8, psyche: 2 }, passiv: "Stressabbau", desc: "Fischereischein vorhanden, Fische eher nicht." },
  foto: { minAge: 8, name: "Fotografie", energie: 15, geld: 0, eff: { stress: -4, psyche: 2, followers: 6 }, passiv: "Follower", desc: "Stadtansichten für Social Media." },
  gaming: { minAge: 6, name: "Videospiele", energie: 6, geld: 0, eff: { stress: -6, psyche: 1, gesundheit: -0.3 }, passiv: "Stressabbau", desc: "Nur noch eine Runde." },
};

export const ACTIVITIES = {
  joggen: { minAge: 8, name: "Joggen im Park", energie: 20, geld: 0, eff: { gesundheit: 4, stress: -6, psyche: 1 }, desc: "Fünf Kilometer um den Kesselsee." },
  gym: { minAge: 16, name: "Fitnessstudio", energie: 25, geld: 0, needGym: true, eff: { gesundheit: 6, stress: -8 }, desc: "Mitgliedschaft nötig (29 €/Monat)." },
  kino: { minAge: 6, name: "Kino", energie: 10, geld: 14, eff: { stress: -10, psyche: 2 }, desc: "Popcorn inklusive." },
  kneipe: { minAge: 18, name: "Kneipenabend", energie: 15, geld: 30, eff: { stress: -14, gesundheit: -3, netzwerk: 2, psyche: 2 }, desc: "Ab Rang Stadtrat: Gefahr peinlicher Fotos." },
  ehrenamt: { minAge: 16, name: "Ehrenamt bei der Tafel", energie: 30, geld: 0, eff: { ansehen: 3, beliebtheit: 2, karma: 2, stress: -2, psyche: 3 }, desc: "Lebensmittel sortieren, Ausgabe helfen." },
  meditation: { minAge: 8, name: "Meditation", energie: 6, geld: 0, eff: { stress: -9, psyche: 3 }, desc: "Zehn Minuten Atemübung mit App." },
  freunde: { minAge: 4, name: "Freunde treffen", energie: 15, geld: 12, eff: { stress: -8, psyche: 5, netzwerk: 0.5 }, desc: "Pizza bei Tobi, alte Geschichten." },
  arzt: { name: "Hausarzt", energie: 15, geld: 10, eff: { gesundheit: 14 }, desc: "Wartezimmer, Rezept, Krankschreibung bei Bedarf." },
  wochenende: { minAge: 18, name: "Wochenendtrip an die Küste", energie: 0, geld: 360, days: 2, eff: { stress: -30, gesundheit: 5, psyche: 10 }, desc: "Zwei Tage Meer. Du bist nicht erreichbar." },
  urlaub: { minAge: 18, name: "Pauschalurlaub (7 Tage)", energie: 0, geld: 1450, days: 7, eff: { stress: -60, gesundheit: 10, psyche: 20 }, desc: "All-inclusive. In einer Krise ein PR-Desaster." },
  therapie: { minAge: 15, name: "Psychotherapie-Sitzung", energie: 15, geld: 0, needTherapie: true, eff: { psyche: 9, stress: -8 }, desc: "Erst nach erfolgreicher Platzsuche möglich." },
};

// ---------------------------------------------------------------------
// Parteien, Ressorts, Medien
// ---------------------------------------------------------------------
export const PARTIES = {
  SU: { name: "Soziale Union", short: "SU", color: "#e0685c", line: "sozialdemokratisch" },
  VdM: { name: "Volkspartei der Mitte", short: "VdM", color: "#6f95e8", line: "konservativ" },
  OL: { name: "Ökologische Liste", short: "ÖL", color: "#56b97a", line: "ökologisch" },
  LR: { name: "Liberale Reformer", short: "LR", color: "#e6c14f", line: "wirtschaftsliberal" },
  NB: { name: "Neue Bewegung", short: "NB", color: "#a97ee0", line: "populistisch" },
};
// ideologische Nähe (0 = gleich, höher = weiter weg)
export const PARTY_DIST = {
  SU: { SU: 0, VdM: 2, OL: 1, LR: 3, NB: 3 },
  VdM: { SU: 2, VdM: 0, OL: 3, LR: 1, NB: 2 },
  OL: { SU: 1, VdM: 3, OL: 0, LR: 2, NB: 4 },
  LR: { SU: 3, VdM: 1, OL: 2, LR: 0, NB: 3 },
  NB: { SU: 3, VdM: 2, OL: 4, LR: 3, NB: 0 },
};

export const RESSORTS = {
  finanzen: "Finanzen",
  arbeit: "Arbeit und Soziales",
  inneres: "Inneres und Heimat",
  wirtschaft: "Wirtschaft und Klima",
  gesundheit: "Gesundheit",
  bildung: "Bildung und Forschung",
  verteidigung: "Verteidigung",
};

export const MEDIA = {
  tagesblatt: "Kesselbacher Tagesblatt",
  beobachter: "Der Beobachter",
  blitz: "Blitz-Zeitung",
  kanalk: "Kanal K Nachrichten",
  social: "Social Media",
};

// ---------------------------------------------------------------------
// Staatshaushalt (Mrd. € pro Monat)
// ---------------------------------------------------------------------
export const BUDGET = {
  soziales: { name: "Sozialprogramme", base: 9.0, min: 4, max: 16, desc: "Wohngeld, Kinderzuschlag, Jugendhilfe. Stärkt die Zufriedenheit." },
  rente: { name: "Rentenzuschuss", base: 12.5, min: 8, max: 18, desc: "Bundeszuschuss zur Rentenkasse. Ältere Wähler achten genau darauf." },
  gesundheit: { name: "Gesundheit", base: 5.2, min: 2.5, max: 9, desc: "Kliniken, Pflege. Gesundheit erholt sich schneller." },
  bildung: { name: "Bildung und Forschung", base: 4.0, min: 2, max: 8, desc: "Schulen, Hochschulen, Weiterbildung. Langfristig mehr Wachstum." },
  polizei: { name: "Polizei und innere Sicherheit", base: 2.1, min: 1, max: 5, desc: "Mehr Streifen, mehr Ermittlungen. Schwarzmarkt wird riskanter." },
  verteidigung: { name: "Verteidigung", base: 4.4, min: 2, max: 9, desc: "Einsatzbereitschaft der Streitkräfte, Abschreckung im Ausland." },
  infrastruktur: { name: "Verkehr und Infrastruktur", base: 4.8, min: 2, max: 9, desc: "Brücken, Schiene, Glasfaser. Treibt das Wachstum." },
  umwelt: { name: "Umwelt und Klima", base: 1.6, min: 0.5, max: 5, desc: "Renaturierung, Förderprogramme, Hochwasserschutz." },
  verwaltung: { name: "Verwaltung und Digitales", base: 2.6, min: 1.2, max: 5, desc: "Personal in Ämtern. Mehr Geld = schnellere Bürgergeld-Bescheide." },
  wirtschaft: { name: "Wirtschaftsförderung", base: 2.2, min: 0.5, max: 5, desc: "Subventionen, Gründerhilfen. Senkt die Arbeitslosigkeit." },
};

// ---------------------------------------------------------------------
// Gesetze
// ---------------------------------------------------------------------
export const LAWS = {
  digital: { name: "Digitale-Verwaltung-Gesetz", ressort: "inneres", desc: "Bürgergeld-Anträge online stellen und sofort prüfen lassen. Bearbeitung 5 Tage schneller.", kosten: 0.6, target: { zufriedenheit: 2, wachstum: 0.1 }, align: { SU: 1, VdM: 0, OL: 1, LR: 2, NB: -1 }, controversy: 10, pop: 3, stocks: { DIGI: 0.12 } },
  buerokratie: { name: "Bürokratieentlastungsgesetz", ressort: "wirtschaft", desc: "Weniger Nachweise: Kontoauszüge nur noch für einen Monat, seltener Nachforderungen.", kosten: 0.1, target: { wachstum: 0.3, zufriedenheit: 1 }, align: { SU: 0, VdM: 1, OL: 0, LR: 2, NB: 1 }, controversy: 5, pop: 2 },
  mietbremse: { name: "Verschärfte Mietpreisbremse", ressort: "inneres", desc: "Alle Mieten sinken um 10 %, Mieterhöhungen sind ausgeschlossen. Vermieter verdienen weniger.", kosten: 0.2, target: { zufriedenheit: 4, wachstum: -0.15 }, align: { SU: 2, VdM: -1, OL: 1, LR: -2, NB: 1 }, controversy: 25, pop: 5, stocks: { ARDB: -0.1 } },
  klima: { name: "Klimaschutz-Sofortprogramm", ressort: "wirtschaft", desc: "Wärmepumpen-Förderung, Windkraft-Ausbau, höherer CO₂-Preis.", kosten: 1.4, target: { umwelt: 15, wachstum: -0.1, zufriedenheit: 1 }, align: { OL: 2, SU: 1, VdM: -1, LR: -1, NB: -2 }, controversy: 30, pop: 1, stocks: { KESS: -0.06 } },
  bildung: { name: "Bildungsoffensive 2030", ressort: "bildung", desc: "Weiterbildungen kosten die Hälfte und brauchen einen Termin weniger.", kosten: 1.1, target: { bildung: 10, zufriedenheit: 2, wachstum: 0.15 }, align: { SU: 2, VdM: 1, OL: 2, LR: 1, NB: 0 }, controversy: 5, pop: 3 },
  pflege: { name: "Pflege- und Praxisreform", ressort: "gesundheit", desc: "Arztbesuche ohne Zuzahlung, Gesundheit erholt sich schneller, Therapieplätze schneller.", kosten: 1.0, target: { zufriedenheit: 4 }, align: { SU: 2, VdM: 1, OL: 1, LR: -1, NB: 1 }, controversy: 10, pop: 4, stocks: { NOVA: 0.05 } },
  sicherheit: { name: "Sicherheitspaket", ressort: "inneres", desc: "Mehr Polizei, Videoüberwachung an Bahnhöfen, schnellere Verfahren.", kosten: 0.7, target: { sicherheit: 12, zufriedenheit: 1 }, align: { VdM: 2, NB: 2, SU: 0, OL: -2, LR: -1 }, controversy: 30, pop: 2 },
  trojaner: { name: "Ermittlungsbefugnisgesetz", ressort: "inneres", desc: "Online-Durchsuchung und Finanzermittlungen. Schwarzmarkt und Schwarzgeld fliegen öfter auf.", kosten: 0.3, target: { sicherheit: 6, zufriedenheit: -2 }, align: { VdM: 1, NB: 1, SU: -1, OL: -2, LR: -2 }, controversy: 45, pop: -2 },
  steuerfahndung: { name: "Steuerfahndung stärken", ressort: "finanzen", desc: "2.000 neue Fahnderinnen und Fahnder. Bringt 0,6 Mrd. € im Monat, Schwarzgeld fliegt öfter auf.", kosten: -0.6, target: { zufriedenheit: 1 }, align: { SU: 2, OL: 1, VdM: 0, LR: -1, NB: 1 }, controversy: 15, pop: 2 },
  vermoegen: { name: "Vermögensteuer (1 %)", ressort: "finanzen", desc: "1 % pro Jahr auf Vermögen über 2 Mio. €. Bringt rund 1,1 Mrd. € im Monat.", kosten: -1.1, target: { zufriedenheit: 2, wachstum: -0.2 }, align: { SU: 2, OL: 1, VdM: -2, LR: -2, NB: 0 }, controversy: 40, pop: 3, stocks: { KLB: -0.05 } },
  erbschaft: { name: "Erbschaftsteuerreform", ressort: "finanzen", desc: "Große Erbschaften werden stärker besteuert. 0,5 Mrd. € im Monat.", kosten: -0.5, target: { zufriedenheit: 1 }, align: { SU: 2, OL: 1, VdM: -2, LR: -2, NB: -1 }, controversy: 35, pop: 1 },
  unternehmen: { name: "Unternehmensteuerreform", ressort: "finanzen", desc: "Bessere Abschreibungen, weniger Bürokratie für Betriebe. Mehr Wachstum, weniger Arbeitslose.", kosten: 0.9, target: { wachstum: 0.5, arbeitslosigkeit: -0.4, zufriedenheit: -1 }, align: { LR: 2, VdM: 2, SU: -2, OL: -1, NB: 0 }, controversy: 30, pop: -1, ansehen: 4, stocks: { LOGI: 0.06, ARDB: 0.05, KLB: 0.05 } },
  grundeinkommen: { name: "Grundeinkommen-Pilotprojekt", ressort: "arbeit", desc: "Alle Bürgergeld-Beziehenden erhalten 150 € zusätzlich im Monat.", kosten: 0.8, target: { zufriedenheit: 3, arbeitslosigkeit: 0.2 }, align: { SU: 1, OL: 2, NB: 1, VdM: -2, LR: -2 }, controversy: 45, pop: 4 },
  moratorium: { name: "Sanktionsmoratorium", ressort: "arbeit", desc: "Jobcenter dürfen keine Leistungsminderungen mehr verhängen.", kosten: 0.1, target: { zufriedenheit: 1 }, align: { SU: 1, OL: 1, VdM: -2, LR: -1, NB: -1 }, controversy: 35, pop: 1 },
  grundsicherung: { name: "Neue Grundsicherung", ressort: "arbeit", desc: "Strengere Regeln: Minderungen 30 %, kürzere Karenzzeit, Vermögensfreibetrag 15.000 €.", kosten: -0.4, target: { arbeitslosigkeit: -0.2, zufriedenheit: -1 }, align: { VdM: 2, LR: 2, NB: 1, SU: -1, OL: -2 }, controversy: 40, pop: -1, ansehen: 3 },
  kindergrundsicherung: { name: "Kindergrundsicherung", ressort: "arbeit", desc: "Kindergeld steigt auf 330 €, ein Antrag statt fünf.", kosten: 1.2, target: { zufriedenheit: 3 }, align: { SU: 2, OL: 2, NB: 0, VdM: 0, LR: -1 }, controversy: 15, pop: 4 },
  rente: { name: "Rentenpaket III", ressort: "arbeit", desc: "Rentenniveau gesichert, Grundrente erhöht. Teuer, aber beliebt.", kosten: 1.6, target: { zufriedenheit: 5 }, align: { SU: 2, VdM: 1, NB: 1, OL: 0, LR: -2 }, controversy: 15, pop: 5 },
  viertage: { name: "Vier-Tage-Woche (Pilot)", ressort: "arbeit", desc: "Freiwillige 4-Tage-Woche bei vollem Lohn in Behörden. Mehr Energie für Beschäftigte.", kosten: 0.4, target: { zufriedenheit: 3, wachstum: -0.1 }, align: { SU: 1, OL: 2, NB: 0, VdM: -1, LR: -2 }, controversy: 30, pop: 3 },
  lobby: { name: "Strenges Lobbyregister", ressort: "inneres", desc: "Alle Lobbykontakte werden veröffentlicht. Bestechung fällt doppelt so schnell auf.", kosten: 0.05, target: { zufriedenheit: 3 }, align: { OL: 2, SU: 1, NB: 1, VdM: 0, LR: -1 }, controversy: 20, pop: 3, ansehen: 3 },
  transparenz: { name: "Transparenzgesetz für Abgeordnete", ressort: "inneres", desc: "Nebeneinkünfte werden auf den Cent veröffentlicht. Lobbyverträge werden riskant.", kosten: 0, target: { zufriedenheit: 2 }, align: { OL: 2, SU: 1, NB: 2, VdM: -1, LR: -1 }, controversy: 25, pop: 3 },
  diaeten: { name: "Diätenerhöhung", ressort: "inneres", desc: "Abgeordnete, Regierung und Staatsspitze verdienen 12 % mehr. Das Volk ist empört.", kosten: 0.02, target: { zufriedenheit: -3 }, align: { VdM: 1, SU: 0, LR: 1, OL: -1, NB: -2 }, controversy: 40, pop: -8 },
  tempolimit: { name: "Tempolimit 130", ressort: "wirtschaft", desc: "Höchstgeschwindigkeit auf Autobahnen. Weniger CO₂, viel Ärger.", kosten: 0, target: { umwelt: 4, zufriedenheit: -1 }, align: { OL: 2, SU: 1, VdM: -1, LR: -2, NB: -2 }, controversy: 35, pop: -1 },
  ticket: { name: "Republik-Ticket für 29 €", ressort: "wirtschaft", desc: "Bundesweiter Nahverkehr für 29 € im Monat. Pendeln kostet weniger Energie.", kosten: 0.7, target: { zufriedenheit: 3, umwelt: 3 }, align: { OL: 2, SU: 2, NB: 1, VdM: 0, LR: -1 }, controversy: 10, pop: 4 },
  wehrdienst: { name: "Neuer Wehrdienst", ressort: "verteidigung", desc: "Freiwilliger Wehrdienst mit Musterung aller 18-Jährigen. Bereitschaft steigt.", kosten: 0.6, target: { zufriedenheit: -2 }, bereitschaft: 12, align: { VdM: 2, NB: 1, LR: 0, SU: -1, OL: -2 }, controversy: 40, pop: -2, stocks: { WEHR: 0.1 } },
  schuldenbremse: { name: "Schuldenbremse lockern", ressort: "finanzen", desc: "Einmalig 30 Mrd. € für Investitionen. Die Staatsschulden steigen.", kosten: 0, once: { staatskasse: 30, schulden: 30 }, target: { wachstum: 0.2 }, align: { SU: 1, OL: 1, NB: 0, VdM: -1, LR: -2 }, controversy: 35, pop: 1, ansehen: -3 },
};

// ---------------------------------------------------------------------
// Krisen
// ---------------------------------------------------------------------
export const CRISES = {
  hochwasser: {
    name: "Jahrhunderthochwasser in Kesselbach", scope: "lokal",
    desc: "Der Kesselbach ist über die Ufer getreten. Keller laufen voll, die Altstadt steht unter Wasser.",
    options: [
      { label: "Katastrophenfall ausrufen", desc: "Feuerwehr, THW und Hilfskräfte anfordern. Kostet 1,2 Mio. € aus der Stadtkasse.", eff: { beliebtheit: 8, ansehen: 5, stress: 10 }, stadtkasse: -1.2 },
      { label: "In Gummistiefeln vor Ort helfen", desc: "Sandsäcke schleppen, Hände schütteln, Fotos machen.", eff: { beliebtheit: 5, energie: -40, stress: 6, gesundheit: -3 } },
      { label: "Erst ein Gutachten abwarten", desc: "Keine Kosten. Keine Taten.", eff: { beliebtheit: -12, ansehen: -6 } },
    ], worst: 2,
  },
  energie: {
    name: "Energiepreiskrise", scope: "national",
    desc: "Die Gaspreise haben sich verdreifacht. Nebenkosten steigen um 60 € pro Monat, solange die Krise anhält.",
    options: [
      { label: "Energiepreisdeckel", desc: "Der Staat übernimmt die Spitzen. Kostet 18 Mrd. €.", nation: { staatskasse: -18, zufriedenheit: 6, inflation: -0.6 }, eff: { beliebtheit: 6 } },
      { label: "Kohlereserve hochfahren", desc: "Billiger, aber schlecht fürs Klima.", nation: { umwelt: -8, inflation: -0.3 }, eff: { beliebtheit: 2, ansehen: -2 } },
      { label: "Sparappell an die Bevölkerung", desc: "„Pullover an, Heizung runter.“", nation: { zufriedenheit: -6, inflation: 0.5 }, eff: { beliebtheit: -8 } },
    ], worst: 2, stocks: { KESS: 0.18 },
  },
  bank: {
    name: "Bankenkrise", scope: "national",
    desc: "Die Kesselbacher Landesbank meldet Milliardenverluste. Die Börse bricht ein.",
    options: [
      { label: "Bank mit Steuergeld retten", desc: "25 Mrd. € Rettungspaket.", nation: { staatskasse: -25, wachstum: 0.2, zufriedenheit: -4 }, eff: { beliebtheit: -4, ansehen: 5 } },
      { label: "Verstaatlichen", desc: "Der Staat übernimmt die Bank.", nation: { staatskasse: -15, schulden: 10, wachstum: -0.2 }, eff: { beliebtheit: 3, ansehen: -2 } },
      { label: "Pleite zulassen", desc: "Marktwirtschaft pur.", nation: { wachstum: -1.4, arbeitslosigkeit: 0.6, zufriedenheit: -6 }, eff: { beliebtheit: -10, ansehen: -6 } },
    ], worst: 2, stocks: { KLB: -0.35, ALL: -0.12 },
  },
  virus: {
    name: "Neue Virusvariante", scope: "national",
    desc: "Eine ansteckende Atemwegsvariante breitet sich aus. Das Krankheitsrisiko für alle steigt.",
    options: [
      { label: "Impfkampagne starten", desc: "6 Mrd. €, Impfbusse in jeder Stadt.", nation: { staatskasse: -6, zufriedenheit: 3 }, eff: { beliebtheit: 4, ansehen: 3 } },
      { label: "Maskenpflicht und Homeoffice", desc: "Wirksam, aber unbeliebt.", nation: { wachstum: -0.3, zufriedenheit: -2 }, eff: { beliebtheit: -3, ansehen: 4 } },
      { label: "Nichts unternehmen", desc: "„Das ist eine normale Grippe.“", nation: { zufriedenheit: -5 }, eff: { beliebtheit: -6, ansehen: -5 } },
    ], worst: 2, stocks: { NOVA: 0.25, ALL: -0.05 },
  },
  streik: {
    name: "Bundesweiter Bahnstreik", scope: "national",
    desc: "Die Gewerkschaft legt den Bahnverkehr lahm. Pendeln und Schichten kosten mehr Energie.",
    options: [
      { label: "Schlichter einsetzen", desc: "Ein ehemaliger Verfassungsrichter vermittelt.", nation: { staatskasse: -0.5, zufriedenheit: 2 }, eff: { beliebtheit: 3, ansehen: 3 } },
      { label: "Tarifeinheit per Gesetz", desc: "Hart durchgreifen.", nation: { zufriedenheit: -2 }, eff: { beliebtheit: -5, ansehen: 5 } },
      { label: "Aussitzen", desc: "Irgendwann geht denen das Streikgeld aus.", nation: { wachstum: -0.3, zufriedenheit: -4 }, eff: { beliebtheit: -6 } },
    ], worst: 2, stocks: { LOGI: -0.12 },
  },
  cyber: {
    name: "Hackerangriff auf die Behörden-IT", scope: "national",
    desc: "Erpressersoftware legt Jobcenter und Bürgerämter lahm. Bürgergeld-Anträge verzögern sich um 7 Tage.",
    options: [
      { label: "IT-Notfallteam einsetzen", desc: "2 Mrd. € für Wiederherstellung und Härtung.", nation: { staatskasse: -2, zufriedenheit: 2 }, eff: { beliebtheit: 3, ansehen: 4 } },
      { label: "Lösegeld zahlen", desc: "Schnell, diskret, verboten. Fliegt das auf, wird es teuer.", nation: { staatskasse: -0.3 }, eff: { verdacht: 15, korruption: 6, ansehen: -1 } },
      { label: "Systeme zwei Wochen abschalten", desc: "Sicher, aber alles steht still.", nation: { zufriedenheit: -5 }, eff: { beliebtheit: -4 } },
    ], worst: 2, stocks: { DIGI: -0.15 },
  },
  duerre: {
    name: "Dürresommer", scope: "national",
    desc: "Ernteausfälle, Lebensmittel werden teurer: Einkäufe kosten 30 % mehr.",
    options: [
      { label: "Agrarhilfen auszahlen", desc: "4 Mrd. € für die Landwirtschaft.", nation: { staatskasse: -4, zufriedenheit: 2, inflation: -0.3 }, eff: { beliebtheit: 3 } },
      { label: "Wasser rationieren", desc: "Gärten gießen verboten.", nation: { zufriedenheit: -3, umwelt: 3 }, eff: { beliebtheit: -2, ansehen: 2 } },
      { label: "Abwarten", desc: "Es wird schon regnen.", nation: { inflation: 0.6, zufriedenheit: -4 }, eff: { beliebtheit: -5 } },
    ], worst: 2, stocks: { AGRA: 0.15 },
  },
  haushalt: {
    name: "Haushaltsloch", scope: "national",
    desc: "Die Staatskasse ist im Minus. Die Ratingagenturen werden nervös.",
    options: [
      { label: "Ausgaben kürzen", desc: "Sparpaket über alle Ressorts (−8 % Budget).", nation: { zufriedenheit: -5, staatskasse: 12, kuerzen: 0.92 }, eff: { beliebtheit: -5, ansehen: 4 } },
      { label: "Einkommensteuer +2 Punkte", desc: "Mehr Einnahmen, weniger Netto für alle.", nation: { est: 2 }, eff: { beliebtheit: -6, ansehen: 2 } },
      { label: "Neue Schulden aufnehmen", desc: "15 Mrd. € frisches Geld.", nation: { schulden: 15, staatskasse: 15 }, eff: { ansehen: -4 } },
    ], worst: 2,
  },
  grenze: {
    name: "Diplomatische Krise mit Ostravien", scope: "national",
    desc: "Der Nachbarstaat Ostravien zieht Truppen an der Grenze zusammen und weist Diplomaten aus. Die internationale Spannung steigt.",
    options: [
      { label: "Gipfeltreffen anbieten", desc: "Diplomatie zuerst. Gelingt besser mit Diplomatie-Kurs.", nation: { spannung: -18, zufriedenheit: 2 }, eff: { ansehen: 5, stress: 6 } },
      { label: "Streitkräfte in Bereitschaft versetzen", desc: "Abschreckung. Wirkt stärker bei hoher Einsatzbereitschaft.", nation: { spannung: -8, staatskasse: -1.5 }, eff: { ansehen: 3, beliebtheit: 1 }, military: true },
      { label: "Wirtschaftssanktionen verhängen", desc: "Teuer für beide Seiten.", nation: { spannung: 4, wachstum: -0.3, inflation: 0.4 }, eff: { beliebtheit: 2, ansehen: -1 } },
    ], worst: 2, stocks: { WEHR: 0.2, ALL: -0.04 },
  },
  proteste: {
    name: "Massenproteste gegen die Regierung", scope: "national",
    desc: "Hunderttausende demonstrieren gegen Teuerung und Politik. Die Zufriedenheit ist im Keller.",
    options: [
      { label: "Dialogforum mit den Protestierenden", desc: "Zuhören, Zugeständnisse machen.", nation: { zufriedenheit: 5, staatskasse: -1 }, eff: { beliebtheit: 5, ansehen: -1 } },
      { label: "Polizei räumt die Plätze", desc: "Ruhe, aber Bilder, die niemand sehen will.", nation: { sicherheit: 4, zufriedenheit: -4 }, eff: { beliebtheit: -9, ansehen: 2 } },
      { label: "Entlastungspaket", desc: "10 Mrd. € Einmalzahlung für alle.", nation: { staatskasse: -10, zufriedenheit: 8, inflation: 0.3 }, eff: { beliebtheit: 7 } },
    ], worst: 1,
  },
  rezession: {
    name: "Rezession", scope: "national",
    desc: "Die Wirtschaft schrumpft das zweite Quartal in Folge. Betriebe kündigen.",
    options: [
      { label: "Konjunkturpaket", desc: "20 Mrd. € für Investitionen.", nation: { staatskasse: -20, wachstum: 0.9, arbeitslosigkeit: -0.3 }, eff: { beliebtheit: 3, ansehen: 3 } },
      { label: "Steuern senken", desc: "Einkommensteuer −2 Punkte.", nation: { est: -2, wachstum: 0.4 }, eff: { beliebtheit: 5, ansehen: -1 } },
      { label: "Sparkurs halten", desc: "Solide Finanzen, harte Zeiten.", nation: { wachstum: -0.4, arbeitslosigkeit: 0.4, zufriedenheit: -4 }, eff: { ansehen: 2, beliebtheit: -5 } },
    ], worst: 2, stocks: { ALL: -0.08 },
  },
};

// ---------------------------------------------------------------------
// Stadtpolitik
// ---------------------------------------------------------------------
export const STADTPROJEKTE = {
  stadtfest: { name: "Kesselbacher Stadtfest", kosten: 0.3, dauer: 3, eff: { beliebtheit: 4, stress: -4 }, desc: "Bierbuden, Blaskapelle, Riesenrad." },
  radwege: { name: "Radwegenetz Innenstadt", kosten: 0.9, dauer: 12, eff: { beliebtheit: 3, ansehen: 2 }, desc: "14 km geschützte Radstreifen." },
  buergeramt: { name: "Digitales Bürgeramt", kosten: 1.2, dauer: 15, eff: { ansehen: 5, beliebtheit: 2 }, desc: "Bürgergeld-Anträge in Kesselbach werden 3 Tage schneller bearbeitet." },
  kita: { name: "Kita „Kesselzwerge“", kosten: 1.8, dauer: 25, eff: { beliebtheit: 6, ansehen: 3 }, desc: "120 neue Betreuungsplätze." },
  gewerbe: { name: "Gewerbegebiet Nord", kosten: 2.0, dauer: 30, eff: { ansehen: 6, beliebtheit: -2 }, desc: "Ansiedlungen bringen 0,35 Mio. € Gewerbesteuer pro Monat." },
  freibad: { name: "Freibad sanieren", kosten: 2.4, dauer: 20, eff: { beliebtheit: 8 }, desc: "Das Freibad war drei Sommer geschlossen." },
  hochwasserschutz: { name: "Hochwasserschutzmauer", kosten: 3.1, dauer: 35, eff: { ansehen: 4, beliebtheit: 3 }, desc: "Hochwasser richtet danach kaum noch Schäden an." },
  sozialwohnungen: { name: "120 Sozialwohnungen", kosten: 4.5, dauer: 40, eff: { beliebtheit: 10, ansehen: 2 }, desc: "Mieten in Kesselbach sinken um 5 %." },
};

export const RAT_TOPS = [
  { t: "Bebauungsplan „Wohnquartier Am Kesselbach“", popYes: 1, popNo: -1 },
  { t: "Erhöhung der Kita-Gebühren um 8 %", popYes: -3, popNo: 2 },
  { t: "Neue Straßenbahnlinie zum Gewerbegebiet", popYes: 2, popNo: -1 },
  { t: "Verkauf städtischer Wohnungen an Investor", popYes: -4, popNo: 2 },
  { t: "Umbenennung des Bahnhofsplatzes", popYes: 0, popNo: 0 },
  { t: "Zuschuss für den Sportverein SV Kesselbach 09", popYes: 2, popNo: -2 },
  { t: "Alkoholverbot im Stadtpark", popYes: -1, popNo: 1 },
  { t: "Ausbau der Videoüberwachung am Bahnhof", popYes: 1, popNo: 0 },
  { t: "Grundsteuer-Hebesatz anheben", popYes: -3, popNo: 2 },
  { t: "Städtische Solaranlagen auf Schuldächern", popYes: 2, popNo: -1 },
  { t: "Sozialticket für Bürgergeld-Beziehende", popYes: 3, popNo: -2 },
  { t: "Schließung der Stadtteilbibliothek Nord", popYes: -3, popNo: 2 },
];

export const STADTRAT_ANTRAEGE = {
  spielplatz: { name: "Neuer Spielplatz im Lindenviertel", base: 72, eff: { beliebtheit: 3 } },
  wlan: { name: "Freies WLAN in der Innenstadt", base: 66, eff: { beliebtheit: 3, ansehen: 1 } },
  sozialticket: { name: "Sozialticket für Bürgergeld-Beziehende", base: 50, eff: { beliebtheit: 5, ansehen: -1 } },
  baumschutz: { name: "Baumschutzsatzung", base: 46, eff: { beliebtheit: 2, ansehen: 2 } },
  video: { name: "Videoüberwachung am Bahnhof", base: 52, eff: { beliebtheit: 2, ansehen: -1 } },
  parkgebuehr: { name: "Parkgebühren verdoppeln", base: 34, eff: { beliebtheit: -4, ansehen: 3 } },
};

// ---------------------------------------------------------------------
// Börse
// ---------------------------------------------------------------------
export const STOCKS = {
  KESS: { name: "KesselEnergie AG", sector: "Versorger", price: 42.1, vol: 0.014, drift: 0.0002, div: 0.012 },
  ARDB: { name: "Ardeck Bau SE", sector: "Bau", price: 18.6, vol: 0.022, drift: 0.0003, div: 0.006 },
  LOGI: { name: "LogiTrans Logistik", sector: "Logistik", price: 27.4, vol: 0.019, drift: 0.0003, div: 0.008 },
  KLB: { name: "Kesselbacher Landesbank", sector: "Banken", price: 11.9, vol: 0.021, drift: 0.0002, div: 0.015 },
  NOVA: { name: "NovaPharm", sector: "Pharma", price: 88.3, vol: 0.018, drift: 0.0004, div: 0.004 },
  WEHR: { name: "Wehrtechnik Talheim", sector: "Rüstung", price: 214.0, vol: 0.024, drift: 0.0005, div: 0.003 },
  DIGI: { name: "Digitalis Software", sector: "Technologie", price: 63.5, vol: 0.028, drift: 0.0006, div: 0 },
  AGRA: { name: "AgraFood", sector: "Lebensmittel", price: 34.8, vol: 0.012, drift: 0.0002, div: 0.01 },
  WELT: { name: "Weltindex-ETF", sector: "Fonds", price: 101.2, vol: 0.009, drift: 0.00035, div: 0, etf: true },
};
export const ORDER_FEE = 4.9;

// ---------------------------------------------------------------------
// Schwarzmarkt
// ---------------------------------------------------------------------
export const BLACKMARKET = {
  zeugnis: { name: "Gefälschtes Arbeitszeugnis", geld: 350, desc: "Bewerbungen haben +20 % Chance. Fliegt es auf, ist der Job weg.", eff: { verdacht: 6, karma: -4 } },
  diplom: { name: "Gefälschtes Hochschuldiplom", geld: 2400, desc: "+15 Bildung sofort. Plagiatsjäger finden so etwas – irgendwann.", eff: { bildung: 15, verdacht: 10, karma: -6 } },
  pillen: { name: "Wachmacher ohne Rezept", geld: 60, desc: "+45 Energie sofort. Schadet Gesundheit und Psyche, macht abhängig.", eff: { energie: 45, gesundheit: -6, psyche: -5, sucht: 8, verdacht: 2 } },
  vermittlung: { name: "Schwarzarbeit-Vermittlung", geld: 80, desc: "Eine Woche lang Bar-Jobs mit doppeltem Lohn.", eff: { verdacht: 4, karma: -2 } },
  follower: { name: "Gekaufte Follower und Bots", geld: 900, desc: "+8.000 Follower, Wahlkampf +5. Plattformen löschen Bots manchmal öffentlich.", eff: { verdacht: 5, karma: -3 } },
  kompromat: { name: "Kompromat über eine Person", geld: 4500, desc: "Pikantes Material über einen Mitspieler. Damit lässt sich Druck machen.", eff: { verdacht: 8, karma: -8, korruption: 5 } },
  konto: { name: "Diskretes Konto im Ausland", geld: 12000, desc: "Schwarzgeld wird bei Prüfungen seltener entdeckt.", eff: { verdacht: 6, korruption: 6 } },
};

// ---------------------------------------------------------------------
// Diverses
// ---------------------------------------------------------------------
export const ROUTINE_DOCS = [
  "die Nebenkostenabrechnung 2026",
  "lückenlose Kontoauszüge der letzten drei Monate (Seite 2 fehlt)",
  "eine Kopie der Rückseite Ihres Personalausweises",
  "eine aktuelle Mietbescheinigung des Vermieters",
  "den Nachweis über die Beendigung Ihres letzten Arbeitsverhältnisses",
];

export const FIRST = ["Alex", "Kim", "Robin", "Sascha", "Jule", "Toni", "Mika", "Charlie", "Noah", "Lea", "Jan", "Nele", "Ben", "Emma", "Elias", "Mila", "Paul", "Sophie", "Can", "Ida", "Luca", "Marie", "Finn", "Hanna"];
export const LAST = ["Weber", "Schulz", "Wagner", "Hoffmann", "Koch", "Richter", "Klein", "Wolf", "Neumann", "Schwarz", "Zimmermann", "Braun", "Hartmann", "Krause", "Lange", "Peters", "Öztürk", "Nowak", "Kaya", "Schmitt"];

export const PARTNER_JOBS = [
  { id: "presse", label: "Journalismus", desc: "Kennt alle Redaktionen. Interviews laufen besser, Streit kann aber durchsickern." },
  { id: "medizin", label: "Medizin", desc: "Achtet auf deine Gesundheit: täglich etwas Erholung." },
  { id: "unternehmen", label: "Eigenes Unternehmen", desc: "Bringt Kontakte in die Wirtschaft mit." },
  { id: "lehramt", label: "Lehramt", desc: "Geduldig und ausgleichend: dämpft deinen Stress." },
  { id: "aktivismus", label: "Aktivismus", desc: "Mobilisiert Leute für dich, hasst aber Lobby-Deals." },
];

const C = ["#e0685c", "#6f95e8", "#56b97a", "#e6c14f", "#a97ee0", "#4fb8c4", "#e08a4f", "#c46fa0", "#8fb85a", "#d4a373"];

// Zehn simulierte Mitspieler – auf jedem Rang einer
export const BOT_TEMPLATES = [
  { vorname: "Aylin", nachname: "Demir", alter: 52, rank: 9, party: "VdM", beruf: "Juristin", ort: "Hauptstadt", money: 412000, health: 71, stress: 64, ansehen: 74, beliebtheit: 51, netzwerk: 84, bildung: 82, erfahrung: 260, loyalitaet: 80, quals: ["verwaltung", "politik", "rhetorik", "krise", "diplomatie"], hidden: { korruption: 28, verdacht: 12, karma: 5, schwarzgeld: 0, geheimnis: "Lässt Umfragen vor Wahlen mit Steuergeld „optimieren“." }, strategy: "aufsteiger", traits: { ehrgeiz: 85, ehrlichkeit: 55 }, color: C[1] },
  { vorname: "Konrad", nachname: "Hellwig", alter: 58, rank: 8, party: "VdM", beruf: "Volkswirt", ort: "Hauptstadt", money: 690000, health: 63, stress: 68, ansehen: 66, beliebtheit: 47, netzwerk: 79, bildung: 80, erfahrung: 210, loyalitaet: 76, quals: ["verwaltung", "politik", "vwl", "rhetorik"], hidden: { korruption: 36, verdacht: 15, karma: -3, schwarzgeld: 85000, geheimnis: "Ließ sich eine Ferienvilla von einem Rüstungslobbyisten renovieren." }, strategy: "lobbyist", traits: { ehrgeiz: 80, ehrlichkeit: 40 }, color: C[9] },
  { vorname: "Sabine", nachname: "Krüger", alter: 47, rank: 7, ressort: "arbeit", party: "SU", beruf: "Gewerkschafterin", ort: "Hauptstadt", money: 96000, health: 66, stress: 58, ansehen: 61, beliebtheit: 49, netzwerk: 66, bildung: 70, erfahrung: 170, loyalitaet: 74, quals: ["verwaltung", "politik", "rhetorik"], hidden: { korruption: 8, verdacht: 4, karma: 14, schwarzgeld: 0, geheimnis: "Den Doktortitel auf ihrer Website hat sie nie erworben." }, strategy: "idealist", traits: { ehrgeiz: 70, ehrlichkeit: 78 }, color: C[0] },
  { vorname: "Tobias", nachname: "Rehm", alter: 39, rank: 6, party: "LR", beruf: "Steuerberater", ort: "Kesselbach", money: 210000, health: 77, stress: 49, ansehen: 50, beliebtheit: 42, netzwerk: 58, bildung: 72, erfahrung: 110, loyalitaet: 62, quals: ["verwaltung", "politik", "vwl"], hidden: { korruption: 22, verdacht: 9, karma: 0, schwarzgeld: 0, geheimnis: "Berät nebenbei eine Glücksspielfirma – nicht angemeldet." }, strategy: "aufsteiger", traits: { ehrgeiz: 88, ehrlichkeit: 50 }, color: C[8] },
  { vorname: "Friedrich", nachname: "von Ardeck", titel: "Dr.", alter: 61, rank: 5, party: "LR", beruf: "Bauunternehmer", ort: "Kesselbach", money: 1850000, health: 62, stress: 41, ansehen: 57, beliebtheit: 39, netzwerk: 72, bildung: 74, erfahrung: 120, loyalitaet: 55, quals: ["verwaltung", "vwl"], hidden: { korruption: 58, verdacht: 31, karma: -12, schwarzgeld: 240000, geheimnis: "Parkt 240.000 € in einer Briefkastenfirma auf Zypern." }, strategy: "lobbyist", traits: { ehrgeiz: 75, ehrlichkeit: 22 }, color: C[3] },
  { vorname: "Karin", nachname: "Lehmann", alter: 34, rank: 4, party: "OL", beruf: "Stadtplanerin", ort: "Kesselbach", money: 14200, health: 80, stress: 52, ansehen: 40, beliebtheit: 44, netzwerk: 38, bildung: 66, erfahrung: 38, loyalitaet: 46, quals: ["bewerbung", "verwaltung"], hidden: { korruption: 4, verdacht: 2, karma: 9, schwarzgeld: 0, geheimnis: "Verhandelt heimlich über einen Wechsel zur Sozialen Union." }, strategy: "aufsteiger", traits: { ehrgeiz: 92, ehrlichkeit: 70 }, color: C[2] },
  { vorname: "Nadine", nachname: "Vogt", alter: 31, rank: 3, party: "SU", beruf: "Verwaltungsfachangestellte", ort: "Kesselbach", money: 8700, health: 72, stress: 61, ansehen: 26, beliebtheit: 20, netzwerk: 22, bildung: 48, erfahrung: 24, loyalitaet: 40, quals: ["verwaltung"], hidden: { korruption: 3, verdacht: 1, karma: 6, schwarzgeld: 0, geheimnis: "Bearbeitet Anträge von Leuten, die sie mag, heimlich schneller." }, strategy: "idealist", traits: { ehrgeiz: 45, ehrlichkeit: 75 }, color: C[5], jobcenter: true },
  { vorname: "Jonas", nachname: "Becker", alter: 24, rank: 2, party: "NB", beruf: "Student", ort: "Kesselbach", money: 2300, health: 84, stress: 39, ansehen: 21, beliebtheit: 33, netzwerk: 24, bildung: 41, erfahrung: 9, loyalitaet: 60, quals: [], hidden: { korruption: 12, verdacht: 3, karma: -2, schwarzgeld: 0, geheimnis: "Hat 40.000 Follower für seinen Kanal gekauft." }, strategy: "populist", traits: { ehrgeiz: 80, ehrlichkeit: 45 }, color: C[4] },
  { vorname: "Mehmet", nachname: "Yılmaz", alter: 41, rank: 1, party: null, beruf: "Ex-Kioskbetreiber", ort: "Kesselbach", money: 380, health: 69, stress: 66, ansehen: 19, beliebtheit: 27, netzwerk: 21, bildung: 30, erfahrung: 0, loyalitaet: 50, quals: [], hidden: { korruption: 2, verdacht: 9, karma: 3, schwarzgeld: 0, geheimnis: "Verschweigt dem Jobcenter ein Tagesgeldkonto mit 6.400 €." }, strategy: "aufsteiger", traits: { ehrgeiz: 58, ehrlichkeit: 60 }, color: C[6], bgStatus: "pruefung", hiddenSavings: 6400 },
  { vorname: "Uwe", nachname: "Schröder", alter: 58, rank: 0, party: null, beruf: "Kfz-Mechaniker", ort: "Kesselbach", money: 140, health: 54, stress: 44, ansehen: 11, beliebtheit: 22, netzwerk: 9, bildung: 14, erfahrung: 0, loyalitaet: 50, quals: [], hidden: { korruption: 0, verdacht: 18, karma: -1, schwarzgeld: 3100, geheimnis: "Repariert schwarz Autos im Hinterhof." }, strategy: "buergergeld", traits: { ehrgeiz: 15, ehrlichkeit: 40 }, color: C[7], bgStatus: "bewilligt" },
];

export const BOT_ACTIONS = {
  0: [
    { t: "füllt die Anlage KdU aus", e: { stress: 2 } },
    { t: "wartet im Jobcenter (Wartenummer 117)", e: { stress: 3, energie: -10 } },
    { t: "schreibt Bewerbungen", e: { stress: 1, ansehen: 0.5 }, bew: true },
    { t: "trägt Zeitungen aus", e: { money: 35, gesundheit: 0.5 } },
    { t: "hängt in der Hotline-Warteschleife des Jobcenters", e: { stress: 3 } },
    { t: "sammelt Pfandflaschen", e: { money: 7 } },
    { t: "holt Lebensmittel bei der Tafel", e: { stress: -1 } },
    { t: "sitzt im Bewerbungstraining", e: { bildung: 1 } },
  ],
  1: [
    { t: "räumt Leergut im Getränkemarkt", e: { money: 40, stress: 2 } },
    { t: "kassiert die Spätschicht", e: { money: 40, stress: 3 } },
    { t: "schreibt Bewerbungen", e: { ansehen: 0.5 }, bew: true },
    { t: "füllt die Veränderungsmitteilung fürs Jobcenter aus", e: { stress: 2 } },
    { t: "macht einen Online-Kurs", e: { bildung: 1 } },
  ],
  2: [
    { t: "kopiert Sitzungsvorlagen im Rathaus", e: { erfahrung: 1.5 } },
    { t: "kocht Kaffee für den Fraktionsvorsitz", e: { netzwerk: 1 } },
    { t: "verteilt Flyer in der Fußgängerzone", e: { beliebtheit: 1 } },
    { t: "besucht die Parteiversammlung", e: { netzwerk: 1, loyalitaet: 2 } },
    { t: "schreibt das Protokoll der Amtsleiterrunde", e: { erfahrung: 3, bildung: 0.5 } },
  ],
  3: [
    { t: "bearbeitet Bürgergeld-Anträge (Stapel: 23 Akten)", e: { erfahrung: 2, stress: 3 } },
    { t: "prüft Kontoauszüge auf Unstimmigkeiten", e: { erfahrung: 1.5 } },
    { t: "führt Beratungsgespräche in Raum 2.14", e: { ansehen: 1, stress: 2 } },
    { t: "schreibt Mitwirkungsaufforderungen", e: { erfahrung: 1 } },
    { t: "sitzt in der Teamrunde", e: { netzwerk: 1 } },
  ],
  4: [
    { t: "sitzt in der Ratssitzung", e: { erfahrung: 3, ansehen: 1 } },
    { t: "hält Bürgersprechstunde", e: { beliebtheit: 2, stress: 3 } },
    { t: "gibt dem Tagesblatt ein Interview", e: { beliebtheit: 1, ansehen: 1 } },
    { t: "stellt einen Antrag für neue Radwege", e: { ansehen: 1, erfahrung: 2 } },
    { t: "netzwerkt beim Empfang der Stadtwerke", e: { netzwerk: 2 } },
  ],
  5: [
    { t: "eröffnet das Stadtfest", e: { beliebtheit: 2 } },
    { t: "verhandelt mit Investoren", e: { ansehen: 1, netzwerk: 1 } },
    { t: "leitet die Bürgerversammlung", e: { beliebtheit: 1, stress: 3 } },
    { t: "durchschneidet ein rotes Band an der neuen Kita", e: { beliebtheit: 2 } },
    { t: "prüft den Stadthaushalt", e: { erfahrung: 3, stress: 2 } },
  ],
  6: [
    { t: "redet im Plenum zur Haushaltsdebatte", e: { ansehen: 1, beliebtheit: 1 } },
    { t: "sitzt im Finanzausschuss", e: { erfahrung: 3, netzwerk: 1 } },
    { t: "stellt eine Kleine Anfrage an die Regierung", e: { ansehen: 1 } },
    { t: "macht Wahlkreisarbeit in Kesselbach", e: { beliebtheit: 2 } },
    { t: "trifft Verbandsvertreter beim Parlamentarischen Abend", e: { netzwerk: 2 } },
  ],
  7: [
    { t: "sitzt in der Kabinettssitzung", e: { erfahrung: 3, ansehen: 1 } },
    { t: "tritt in einer Talkshow auf", e: { beliebtheit: 2, stress: 2 } },
    { t: "bringt einen Gesetzentwurf ein", e: { ansehen: 1, erfahrung: 3 } },
    { t: "gibt eine Pressekonferenz", e: { ansehen: 1 } },
    { t: "ist auf Dienstreise in Brüssel", e: { netzwerk: 2, stress: 1 } },
  ],
  8: [
    { t: "leitet die Kabinettssitzung", e: { erfahrung: 3, ansehen: 1 } },
    { t: "verhandelt im Koalitionsausschuss", e: { stress: 3, netzwerk: 1 } },
    { t: "gibt eine Regierungserklärung ab", e: { beliebtheit: 1, ansehen: 1 } },
    { t: "telefoniert mit Staats- und Regierungschefs", e: { ansehen: 1 } },
    { t: "feilt am Bundeshaushalt", e: { erfahrung: 2, stress: 2 } },
  ],
  9: [
    { t: "hält eine Rede an die Nation", e: { beliebtheit: 2 } },
    { t: "empfängt einen Staatsgast", e: { ansehen: 2 } },
    { t: "leitet den Nationalen Sicherheitsrat", e: { stress: 3, ansehen: 1 } },
    { t: "fertigt Gesetze aus", e: { erfahrung: 2 } },
    { t: "reist zum Gipfeltreffen", e: { netzwerk: 2, stress: 2 } },
  ],
  korrupt: [
    { t: "trifft sich diskret mit einem Bauunternehmer", e: { money: 2500, korruption: 4, verdacht: 3 } },
    { t: "nimmt eine „Beraterpauschale“ an", e: { money: 6000, korruption: 5, verdacht: 4 } },
    { t: "löscht E-Mails vom Dienstrechner", e: { verdacht: -4, stress: 3 } },
  ],
  schwarz: [{ t: "schraubt im Hinterhof an einem Golf (bar auf die Hand)", e: { money: 120, schwarzgeld: 120, verdacht: 2 } }],
};

export const ADMIN_PRESETS = [
  "ADMIN-WARNUNG: Verdächtige Aktivitäten erkannt!",
  "SYSTEMALARM: Ihr Konto wird wegen Unregelmäßigkeiten überprüft.",
  "Letzte Verwarnung: Weitere Verstöße führen zur Sperrung.",
  "Steuerfahndung eingeleitet. Halten Sie Ihre Unterlagen bereit.",
  "Das System beobachtet Sie.",
];

export const TIMEFLOW = [
  { id: 0, name: "Pausiert", ms: 0 },
  { id: 1, name: "Langsam", ms: 120000 },
  { id: 2, name: "Normal", ms: 45000 },
  { id: 3, name: "Schnell", ms: 15000 },
];
